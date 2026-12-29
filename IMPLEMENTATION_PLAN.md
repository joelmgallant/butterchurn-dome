# Implementation plan: phase 3, the room view

Spec: `docs/superpowers/specs/2026-12-29-phase-3-room-view-design.md`. Read it first; it
holds the decisions and the reasons. This file holds the order of work and the names the
stages share.

## Rules for every stage

- Test first (vitest, files in `tests/`, named after the module). Pure functions for all
  maths and state; three.js objects only in the scene and wiring modules.
- A stage is done when `npx vitest run`, `npx tsc --noEmit`, `npm run build` and
  `npm run check-page` all pass (`DOME_SOFTWARE_GL=1 npm run check-page` on a machine with
  no GPU). Commit at the end of each stage at least; never amend, never `--no-verify`.
- No module over 200 lines. `src/web/main.ts` is 124 lines now: if the room wiring takes it
  past 200, move the session setup (enter button, reference space, fallback) into
  `src/web/session.ts`.
- Nothing appears in the headset unasked: no label, prompt or panel on a toggle or a scene
  change.
- Only this repository changes. The wire format, the relay, the plugin and the vendored
  Butterchurn are not touched.
- Descriptive names everywhere, including inline callbacks. Comments say why, as the
  existing modules do.
- Update the status line of each stage as it is finished.

## Shared names

These are used across stages. Keep them exactly.

```ts
// src/web/scenes/types.ts
export const SCENE_NAMES = ["dome", "tunnel", "particles", "shards", "terrain", "orb", "fountain", "vortex"] as const;

export interface FrameInfo {
  seconds: number;
  delta: number;
  levels: AudioLevels;
  head: THREE.Vector3;
  /** Horizontal unit vector the viewer is facing. */
  forward: THREE.Vector3;
  /** How much of the real room shows: 0 is full VR (black behind the scene), 1 is the room. */
  room: number;
}

// src/web/roomView.ts
export const ROOM_FADE_SECONDS = 0.5;
export interface RoomViewState { showRoom: boolean; amount: number }
export function initialRoomView(showRoom: boolean): RoomViewState;      // amount starts at the target
export function toggleRoom(state: RoomViewState): RoomViewState;
export function advanceRoomView(state: RoomViewState, deltaSeconds: number): RoomViewState;

// src/web/backdrop.ts
export function createBackdrop(): { mesh: THREE.Mesh; setRoomAmount(amount: number): void };

// src/web/controls.ts
export type Action = Intent | "toggleHud" | "nextScene" | "toggleRoom";

// src/web/config.ts
interface Config { /* existing fields */ showRoom: boolean }             // `room=1`, default false

// src/web/scenes/anchor.ts
export function createAnchorAhead(
  sceneObject: THREE.Object3D,
  placement: { distance: number; height: number },                       // metres ahead, metres above the floor
): (frame: FrameInfo) => void;

// src/web/scenes/pointSprite.ts
export const POINT_SIZE_GLSL: string;       // the gl_PointSize maths from particles.ts, as a function
export const SOFT_DISC_GLSL: string;        // the round soft-edged coverage from particles.ts, as a function
export function trackViewportHeight(points: THREE.Points, uniform: { value: number }, material: THREE.ShaderMaterial): void;

// src/web/scenes/roomAlpha.ts
export const ROOM_ALPHA_GLSL: string;       // float roomAlpha(vec3 colour, float room): mix(1.0, max channel, room)
```

## Stage 1: Mixed-reality session, backdrop, floor reference space

- Goal: the enter button asks for `immersive-ar` when `navigator.xr.isSessionSupported`
  says it is available and for `immersive-vr` otherwise (three.js ships `ARButton`,
  `VRButton` and `XRButton` under `three/addons/webxr/`; use whichever gives this with the
  least code, or a small button of our own). Reference space becomes `local-floor`.
  `backdrop.ts` adds a black inside-out sphere parented to the camera, drawn before every
  scene (render order below all scene content, no depth test or write), with opacity
  `1 - roomAmount`. In this stage the amount is fixed at 0, so the page looks exactly as it
  does today. On the flat page the backdrop is not drawn.
- Success criteria: all five scenes look the same as before on the flat page; the pure
  choice of session type is a tested function (`sessionModeFor(arSupported, vrSupported)`
  returning `"immersive-ar" | "immersive-vr" | null`).
- Tests: `tests/session.test.ts`; existing suites unchanged; `npm run check-page`.
- Note: `local-floor` puts the floor at y = 0 and the head at standing height. The scenes
  that anchor to the head use the head position in the same space, so nothing should move.
  The flat page has no XR pose: put the flat camera at y = 1.6 (one named constant, standing
  eye height) so the floor is at y = 0 everywhere and later stages need no special case.
- Status: Done on the box (unit tests, typecheck, build, page check). The headset check of
  blending, frame rate and scene positions is part of stage 6.

## Stage 2: Room toggle

- Goal: `roomView.ts` (pure reducer above), `toggleRoom` action on the left trigger
  (button 0 of the left pad) and on `R`, `room=1` in the address. `main.ts` advances the
  state each frame, passes `amount` to the backdrop and into `FrameInfo.room`. Dome, tunnel
  and terrain use `ROOM_ALPHA_GLSL` so their alpha goes from 1 to their brightest colour
  channel as `room` goes 0 to 1 (materials become transparent only while `room > 0`, so full
  VR costs nothing extra). Particles and shards are untouched. `FrameInfo.forward` is
  filled in here too: the camera's world direction with y removed and normalised, falling
  back to (0, 0, -1) when the viewer looks straight up or down.
- Success criteria: a held key or trigger toggles once; the amount reaches its target in
  0.5 s and never leaves 0..1; in a fallback `immersive-vr` session and on the flat page the
  state changes and nothing visible breaks.
- Tests: `tests/roomView.test.ts` (toggle, advance, clamping, starting state),
  `tests/controls.test.ts` (left trigger, `R`, repeat counted once like next-scene),
  `tests/config.test.ts` (`room=1`), `check-page` gains a room-on pass for each scene.
- Status: Done on the box. The room pass of the page check draws each scene with the room
  amount at 1 on the flat page; how it looks over a real room is part of stage 6.

## Stage 3: Shared point code, anchor ahead, orb

- Goal: move the point-size and soft-disc shader code and the viewport-height hook out of
  `scenes/particles.ts` into `scenes/pointSprite.ts` with no change in how the cloud looks.
  Add `createAnchorAhead`. Add the `orb` scene: 15,000 points in a thin shell of radius
  0.5 m, centre 1.5 m ahead at 1.2 m above the floor; each point is pushed along its radius
  by the waveform texture sampled at its latitude and the whole radius swells with smoothed
  bass (reuse `particlePulse.ts`). Colour from the MilkDrop frame as in the cloud, additive,
  no depth test or write.
- Files: `scenes/pointSprite.ts`, `scenes/orbLayout.ts` (seed and count to positions on the
  unit sphere plus frame coordinates), `scenes/orb.ts`, registry and `SCENE_NAMES`.
- Success criteria: the particle cloud renders as before; the orb is in view on the flat
  page at `?scene=orb` and placed once, when swapped in.
- Tests: `tests/orbLayout.test.ts` (count, every point on the unit sphere, same seed gives
  the same arrays, frame coordinates in 0..1), `tests/anchor.test.ts` (ahead placement uses
  head and forward once per swap-in, height is absolute), `check-page` covers `orb`.
- Status: Done on the box. `orbMotion.ts` was added beside the listed files so the radius
  maths has a tested reference, as the fountain and vortex have.

## Stage 4: Fountain

- Goal: `fountain` scene, 20,000 points, base on the floor 2 m ahead. Per-point attributes
  written once: launch direction (a cone about 20 degrees wide around straight up), speed,
  phase. In the vertex shader each point runs a loop of fixed length: age = fract(seconds /
  loop + phase) x loop; position = base + velocity x age - half g x age squared, with the
  loop length chosen so the point is back at floor height when the loop ends. Smoothed bass
  scales the speed, and gravity is scaled with it so the loop still ends at the floor.
  Points fade to nothing over the last tenth of the loop.
- Files: `scenes/fountainLayout.ts`, `scenes/fountainMotion.ts` (the same maths as a pure
  TypeScript function, the reference the shader is written from), `scenes/fountain.ts`.
- Success criteria: on the flat page at `?scene=fountain` points rise and fall with no
  visible snap back to the base.
- Tests: `tests/fountainLayout.test.ts`, `tests/fountainMotion.test.ts` (at age 0 and at
  the end of the loop the point is at the base height; height is never below the floor;
  more bass gives a higher peak; fade is 1 mid-loop and 0 at the end).
- Status: Done on the box. Each point's loop is its own flight time, nudged to divide a
  600 s wrap of the shader's clock so long sessions keep their precision.

## Stage 5: Vortex

- Goal: `vortex` scene, 30,000 points centred on the viewer (the existing `createAnchor`),
  radius 0.8 m to 3.5 m, about 1.5 m thick, centred at head height. Each point orbits the
  vertical axis at an angular speed that falls with radius (inner points faster), with a
  slow vertical bob from a per-point phase; smoothed bass widens the radius slightly.
- Files: `scenes/vortexLayout.ts`, `scenes/vortexMotion.ts`, `scenes/vortex.ts`.
- Success criteria: on the flat page at `?scene=vortex` the disc turns smoothly with the
  viewer inside it.
- Tests: `tests/vortexLayout.test.ts` (count, radius and height bounds, determinism),
  `tests/vortexMotion.test.ts` (a point keeps its radius at average bass; inner points
  cover more angle per second than outer ones; height stays inside the disc).
- Status: Done on the box. Angular speeds are whole turns per 3600 s wrap of the shader's
  clock, for the same reason as the fountain's loops.

## Stage 6: Headset pass (from the Mac, with Joel in the headset)

- Goal: run on the Quest 3 with Cider as the source. Judge the blending over the room,
  check the existing five scenes did not move with the floor reference space, and record
  `npm run fps-log` for each of the eight scenes with the room off and on.
- Success criteria: Joel signs off; frame rates are written below; particle counts are
  adjusted if a scene cannot hold frame rate.
- Tests: manual, on the headset. `scripts/fps-log.mjs` may need the room state in its log
  line; add it in stage 2 if it is one line.
- Status: Not started (not a boat stage: the box has no headset)
