# Implementation plan: phase 5, the room-aware swarm

Spec: `docs/superpowers/specs/2026-12-31-phase-5-room-aware-swarm-design.md`. Read it
first; it holds the decisions and the reasons. This file holds the order of work and the
shared names.

## Rules for every stage

- Test first (vitest, files in `tests/`, named after the module). Pure functions for all
  maths and state; three.js and WebXR objects only in the scene, reader and wiring modules.
- A stage is done when `npx vitest run`, `npx tsc --noEmit`, `npm run build` and
  `npm run check-page` all pass (`DOME_SOFTWARE_GL=1 npm run check-page` with no GPU).
  Commit at the end of each stage at least; never amend, never `--no-verify`.
- No module over 200 lines. `src/web/main.ts` (180) and `scripts/check-page.mjs` (181) are
  close already: new wiring goes in `src/web/room/roomSense.ts`, new checks in a new
  script module.
- Nothing appears in the headset unasked. The page never calls `initiateRoomCapture`.
- With `land=0&hide=0` the session options are exactly phase 4's and the swarm's shaders
  do exactly what phase 4's did. With either effect on but its amount at 0, the picture is
  the same as phase 4's.
- Only the swarm changes how it draws. Dome, tunnel, shards and terrain are not touched,
  and three.js's own depth mesh never draws.
- Only this repository changes. `src/protocol`, `src/relay` and `vendor/` are not touched.
- Every GLSL rule has a TypeScript twin next to it that it is written from, with tests.
  Change the two together and say so in a comment, as the formations do.
- Points keep the blending in `createAdditivePoints`.
- Constants are first guesses with names; do not tune for the headset.
- Descriptive names everywhere, including inline callbacks. Comments say why.
- Update each stage's status line as it is finished.

## Shared names

```ts
// src/web/room/surfaces.ts
export const MAX_SURFACES = 16;
type Vector = readonly [number, number, number];
export interface Surface {
  centre: Vector;          // world space, metres
  normal: Vector;          // unit, facing the room side
  across: Vector;          // unit, in the surface
  up: Vector;              // unit, in the surface, at right angles to `across`
  halfAcross: number;      // metres
  halfUp: number;          // metres
}
/** The bounding rectangle of a plane's polygon, in the plane's own space (its y is 0). */
export function polygonBounds(polygon: readonly { x: number; z: number }[]): { centreX: number; centreZ: number; halfX: number; halfZ: number };
/** A surface from a plane's pose (a column-major 4x4, as XRRigidTransform.matrix) and polygon, facing the head. */
export function surfaceFromPlane(poseMatrix: ArrayLike<number>, polygon: readonly { x: number; z: number }[], head: Vector): Surface;
export function largestSurfaces(surfaces: readonly Surface[], limit?: number): Surface[];

// src/web/room/fakeRoom.ts
export function fakeRoomSurfaces(): Surface[];        // floor, four walls, ceiling, one table
export function createFakeDepth(): DepthView;         // stage 4

// src/web/room/depthReader.ts (stage 4)
export interface DepthView {
  texture: THREE.Texture;  // an array texture, one layer per eye
  eyeWidth: number;        // pixels of one eye's part of the frame
  eyeHeight: number;
  near: number;            // metres
  far: number;             // metres; may be Infinity
}

// src/web/room/roomSense.ts
export interface RoomSense {
  /**
   * Called once a frame. Surfaces are [] and depth is null whenever there is nothing to go on.
   * As built it takes no head: surfaces are faced using the session's own viewer pose for the
   * frame, because the camera is only moved to that pose when the frame is drawn.
   */
  read(): { surfaces: readonly Surface[]; depth: DepthView | null };
  /** As built: the fake room as outlines for the flat page, null without `fakeroom=1`. */
  readonly fakeRoomOutline: THREE.Object3D | null;
}
export function createRoomSense(renderer: THREE.WebGLRenderer, config: Pick<Config, "land" | "hide" | "fakeRoom">): RoomSense;

// src/web/scenes/types.ts
interface FrameInfo { /* existing */ surfaces: readonly Surface[]; depth: DepthView | null }
interface SceneSettings { /* existing */ land: boolean; hide: boolean }

// src/web/scenes/swarmLanding.ts
export const SPLASH_DEPTH_M = 0.15;
export const SPLASH_SPREAD_M = 0.12;
/** How far in front of the surface the place is (negative: behind), or null when its foot is outside the rectangle. */
export function distanceInFront(place: Vector, surface: Surface): number | null;
/** Where the point is drawn and how. `shown` is 0..1; `flash` is 0 away from a splash. */
export function landPoint(place: Vector, surfaces: readonly Surface[], spreadTurn: number, landAmount: number):
  { place: Vector; shown: number; flash: number };
export const LANDING_GLSL: string;
export function landAmount(room: number, land: boolean, surfaceCount: number): number;

// src/web/scenes/swarmHiding.ts (stage 4)
export const HIDE_SOFT_EDGE_M = 0.05;
export function metresFromDepth(depth: number, near: number, far: number): number;   // far may be Infinity
export function shownBehind(pointMetres: number, realMetres: number, hideAmount: number): number;
export const HIDING_GLSL: string;
export function hideAmount(room: number, hide: boolean, depthLive: boolean): number;

// src/web/config.ts
interface Config { /* existing */ land: boolean; hide: boolean; fakeRoom: boolean }
// `land=0`, `hide=0` (both default true); `fakeroom=1` (default false)

// src/web/session.ts
export function sessionOptionsFor(config: Pick<Config, "land" | "hide">): XRSessionInit;
```

## Stage 1: Surfaces

- Goal: `room/surfaces.ts` and `room/fakeRoom.ts` (surfaces only), and the three config
  options parsed. Nothing drawn changes.
- Success criteria: a plane's pose and polygon become a rectangle in world space; the
  normal faces the head whichever way the plane's own normal points; the largest sixteen
  are kept; the fake room is a 4 m by 4 m by 2.5 m room centred on the origin with a
  1.2 m by 0.6 m table 0.75 m high, 1 m in front of the origin (towards -z).
- Tests: `tests/surfaces.test.ts` (bounds of a rectangle and of an irregular polygon; a
  floor pose, a wall pose and a rotated table pose; the normal flipped when the head is on
  the other side; axes unit and at right angles; largest-first and the limit),
  `tests/fakeRoom.test.ts` (every normal faces the room's centre at head height; the table
  top faces up), `tests/config.test.ts` (the three options and their defaults).
- Status: Complete

## Stage 2: Landing

- Goal: `scenes/swarmLanding.ts`, wired into the swarm's vertex shader after
  `movedPlace`, in world space (`modelMatrix`), with the surfaces as uniform arrays and
  `landAmount`. `FrameInfo.surfaces`, `SceneSettings.land`, and `room/roomSense.ts`
  returning the fake room when `fakeroom=1` (and nothing otherwise, until stage 3).
  When `land` is off the landing chunk is not in the shader at all, as with streaks.
- Success criteria: with `fakeroom=1&room=1`, rain and the fountain splash on the fake
  floor and table and nothing is drawn below either; the galaxy sparkles where it meets
  the fake walls; a splashing point does not streak; with the room not showing, or with
  `land=0`, the picture is phase 4's.
- Tests: `tests/swarmLanding.test.ts` (in front, behind, and foot outside the rectangle;
  under a table counts; the band draws on the surface, spread by the seeded turn, and
  fades to nothing at its far edge; deeper than the band is not shown; the nearest surface
  wins; `landAmount` 0 returns the place untouched and fully shown; the amount helper).
  Add a `fakeroom=1&room=1&scene=rain` view to the page check and look at its screenshot
  and the fountain's and galaxy's before committing.
- Status: Complete

## Stage 3: Live planes

- Goal: `sessionOptionsFor` adds `plane-detection` as an optional feature when `land` is
  on; `room/planeReader.ts` turns `frame.detectedPlanes` into surfaces through
  `renderer.xr.getFrame()` and `renderer.xr.getReferenceSpace()`, again only when the set
  or a `lastChangedTime` changes; `roomSense` uses it while presenting.
- Success criteria: with `land=0` the options equal phase 4's; a frame without
  `detectedPlanes`, or a plane with no pose this frame, gives no surface and no error;
  planes that have not changed are not worked out again.
- Tests: `tests/session.test.ts` (the options for each combination of `land` and `hide`),
  `tests/planeReader.test.ts` with made-up frames, planes and poses (first read; unchanged
  set not re-read; a changed `lastChangedTime` re-read; a plane removed; no pose; no
  `detectedPlanes`).
- Status: Complete

## Stage 4: Hiding

- Goal: `scenes/swarmHiding.ts` in the swarm's fragment shader; `room/depthReader.ts`
  giving a `DepthView` from `renderer.xr.getDepthTexture()` and keeping
  `renderer.xr.getDepthSensingMesh()` invisible; `sessionOptionsFor` adds `depth-sensing`
  with its `depthSensing` init (GPU usage first) when `hide` is on; `createFakeDepth` and
  `FrameInfo.depth`. When `hide` is off the hiding chunk is not in the shader at all.
- Read first: `node_modules/three/src/renderers/webxr/WebXRDepthSensing.js` (how the depth
  texture is looked up per eye) and `WebXRManager.js` around `getDepthTexture`,
  `getDepthSensingMesh` and where it takes near and far from the depth data. The lookup in
  the swarm's shader must match three.js's own. See how three.js's examples under
  `node_modules/three/examples/jsm/webxr/` ask for depth sensing.
- Success criteria: with `fakeroom=1&room=1`, points behind the fake pillar are not drawn
  and points in front of it are; the edge is soft; with `hide=0` or the room not showing
  the picture is phase 4's; the shards look as they did (three.js's depth mesh never
  draws).
- Tests: `tests/swarmHiding.test.ts` (metres from depth at near, at far and between, and
  with an infinite far; fully shown in front, fading across the soft edge, gone behind;
  `hideAmount` 0 always fully shown; the amount helper), `tests/session.test.ts`
  extended. A page-check view pair, with and without `hide=0`: fewer lit pixels inside the
  pillar's part of the picture with hiding on.
- Status: Not started

## Stage 5: Logger, page check, README

- Goal: the frame-rate logger records landing, hiding, the surface count and whether depth
  is live, beside what it records now; the page check covers the fake-room views in both
  shared and copy mode; the README lists `land`, `hide` and `fakeroom` and says what the
  headset must have (room setup done, the permission granted).
- Success criteria: all four checks pass; `npm run fps-log` output has the new columns; no
  module over 200 lines.
- Tests: unit tests for any new pure helper in the scripts, as `fpsLogTabs.mjs` has.
- Status: Not started

## Stage 6: Headset pass (needs a person in the headset; not for the build box)

- Goal: on Joel's Quest 3 with the room showing: surfaces arrive and face the right way;
  rain and the fountain splash on the real floor and a real table; wide formations sparkle
  on the walls; furniture hides the swarm with a soft edge and the depth lines up in both
  eyes; nothing changes in the dome, tunnel, shards or terrain, or with the room not
  showing. Frame rates logged with both effects on, with `hide=0`, and with
  `land=0&hide=0`. Constants settled. Decide whether hiding stays on by default.
- Status: Not started
