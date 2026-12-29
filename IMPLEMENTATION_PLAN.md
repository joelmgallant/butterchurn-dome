# Implementation plan: phase 4, the swarm

Spec: `docs/superpowers/specs/2026-12-29-phase-4-swarm-design.md`. Read it first; it holds
the decisions and the reasons. This file holds the order of work and the shared names.

## Rules for every stage

- Test first (vitest, files in `tests/`, named after the module). Pure functions for all
  maths and state; three.js objects only in the scene and wiring modules.
- A stage is done when `npx vitest run`, `npx tsc --noEmit`, `npm run build` and
  `npm run check-page` all pass (`DOME_SOFTWARE_GL=1 npm run check-page` with no GPU).
  Commit at the end of each stage at least; never amend, never `--no-verify`.
- No module over 200 lines. Split by responsibility before it gets there.
- Nothing appears in the headset unasked: no label, prompt or panel on a shift.
- Only this repository changes. `src/protocol`, `src/relay` and `vendor/` are not touched.
- Every GLSL formation or motion function has a TypeScript twin next to it that it is
  written from, with tests. Change the two together and say so in a comment, as
  `fountainMotion.ts` does.
- The shader clock wraps, as it does today for the fountain and vortex. Keep that.
- Points keep the blending in `createAdditivePoints` (colour added, alpha left alone).
- Descriptive names everywhere, including inline callbacks. Comments say why.
- Update each stage's status line as it is finished.

## Shared names

```ts
// src/web/scenes/types.ts
export const SCENE_NAMES = ["dome", "tunnel", "shards", "terrain",
  "particles", "orb", "fountain", "vortex", "galaxy", "ribbons", "rain", "ring"] as const;
export const FORMATION_NAMES = ["particles", "orb", "fountain", "vortex", "galaxy", "ribbons", "rain", "ring"] as const;
export type FormationName = (typeof FORMATION_NAMES)[number];
export function isFormationName(value: unknown): value is FormationName;
// Until a stage adds a formation, leave its name out of both lists.

// src/web/scenes/swarm.ts
export const SWARM_POINT_COUNT = 30_000;
export interface SwarmScene extends DomeScene {      // `name` is the formation showing or being shifted to
  shiftTo(formation: FormationName): void;
}

// src/web/scenes/swarmShift.ts
export const SHIFT_SECONDS = 2;
export interface ShiftState { from: FormationName; to: FormationName; progress: number; waiting: FormationName | null }
export function settledAt(formation: FormationName): ShiftState;                 // from === to, progress 1
export function requestShift(state: ShiftState, formation: FormationName): ShiftState;
export function advanceShift(state: ShiftState, deltaSeconds: number): ShiftState;

// src/web/scenes/formations/<name>.ts, one per formation
export function <name>Position(seeds: PointSeeds, clock: number, audio: SwarmAudio): { x: number; y: number; z: number; brightness: number };
export const <NAME>_GLSL: string;     // vec4 <name>Formation(...): xyz position in swarm space, w brightness

// src/web/scenes/swarmMotion.ts
export interface SwarmAudio { bass: number; mid: number; treble: number }        // smoothed, about 1.0 at average loudness

// src/web/beat.ts
export function detectBeat(state: BeatState, bass: number, deltaSeconds: number): { state: BeatState; beat: boolean };
// src/web/moment.ts
export function detectMoment(state: MomentState, levels: AudioLevels, deltaSeconds: number): { state: MomentState; moment: boolean };

// src/web/config.ts
interface Config { /* existing */ autoShift: boolean; streaks: boolean }         // `shift=0`, `streaks=0`; both default true
```

## Stage 1: The swarm, four formations, shifting on request

- Goal: `scenes/swarm.ts` with per-point seeds and frame coordinates, one shader holding the
  `particles`, `orb`, `fountain` and `vortex` formations (their current shapes, constants
  and motion, moved into `scenes/formations/` with their tests), swarm space fixed at
  swap-in, and `swarmShift.ts`. The scene manager steps between two formations by calling
  `shiftTo` with no curtain; any step into or out of the swarm fades as today. Scene order
  becomes dome, tunnel, shards, terrain, then the formations. Remove the four old scene
  modules and whatever only they used.
- Success criteria: each of the four formations looks as its scene did before, allowing
  for the common count; stepping between them flows over 2 s with a per-point stagger; a
  request during a shift waits and only the latest is kept; a song change behaves like the
  next-scene control; placing again on entering the headset still works.
- Tests: formation reference tests (carried over and adapted), `swarmShift.test.ts`,
  `sceneManager.test.ts` (flow path, fade path, both directions), `check-page` opens every
  formation and checks one shift stays lit with no curtain.
- Status: Not started

## Stage 2: Drift, ripple, three-band response

- Goal: `swarmMotion.ts` and `beat.ts`. Smoothed bass, mid and treble reach the shader.
  Drift: every point is offset a few centimetres along smooth swirling currents (a small
  sum of sines of position and time is enough; no noise texture), with the currents' speed
  set by mids. Ripple: on a beat, a wave leaves the swarm's centre and pushes the points it
  passes outward, dying away over about a second; a new beat starts a new wave. Bass keeps
  driving each formation's reach.
- Success criteria: the cloud visibly moves at average loudness; with silence the swarm is
  calm, not frozen; a beat cannot fire more often than the detector's minimum gap.
- Tests: `swarmMotion.test.ts` (drift is bounded and continuous in time; ripple is zero
  before the wave arrives and after it has passed), `beat.test.ts` (fires on a jump above
  the running average, not on steady level, not inside the minimum gap, not on silence).
- Status: Not started

## Stage 3: Sizes and twinkle

- Goal: a seeded size multiplier per point (most small, a few large; keep the average
  about where it is so brightness does not jump) and a treble-driven twinkle with a
  per-point phase.
- Success criteria: sizes visibly vary in the page check screenshots; with no treble
  nothing flashes.
- Tests: `swarmMotion.test.ts` (size distribution bounds and mean; twinkle is 1 at zero
  treble and bounded above).
- Status: Not started

## Stage 4: Galaxy, ribbons, rain, ring

- Goal: the four new formations as the spec's table describes them, each a module in
  `scenes/formations/` with its twin and tests, added to both name lists and the shader.
- Success criteria: each is in view and lit on the flat page at `?scene=<name>`; rain
  never shows a point snapping from bottom to top; shifts to and from each one flow.
- Tests: one test file per formation (bounds, determinism, its own motion: the galaxy
  turns, a ribbon point stays on its band, a rain point stays in its column and is dark at
  both ends, a ring point keeps its radius), `check-page` covers the new names.
- Status: Not started

## Stage 5: Shifting at big moments

- Goal: `moment.ts` and its wiring. On a big moment, while a formation is showing and no
  shift is running, shift to a different formation chosen at random (the random source is
  passed in, so tests are deterministic). At most once every 20 s. `shift=0` turns it off.
- Success criteria: never leaves or enters the swarm; never fires on steady loud music,
  steady quiet music or silence.
- Tests: `moment.test.ts` (fires on a jump after 4 s of quiet; the three never-fires; the
  20 s gap), `config.test.ts` (`shift=0`), a test that the chosen formation is never the
  current one.
- Status: Not started

## Stage 6: Streaks, and the frame-rate logger

- Goal: a point moving fast across the view is drawn stretched along its direction of
  travel, found by evaluating its position a moment earlier. Behind `streaks=0` and a named
  constant, so it can be switched off without touching anything else, and with a cap on
  how long a streak can be. Also `scripts/fps-log.mjs`: among dome tabs, watch the one that
  is presenting (fall back to the first), and add the formation and the streaks setting to
  its rows.
- Success criteria: with `streaks=0` the shader does no second evaluation and the picture
  is as stage 5 left it; with streaks on, a slow point is still a round dot.
- Tests: reference function for the stretch (zero speed gives a round point, length is
  capped, direction follows travel), `config.test.ts` (`streaks=0`), `check-page` runs a
  formation both ways.
- Status: Not started

## Stage 7: Headset pass (from the Mac, with Joel in the headset)

- Goal: run on the Quest 3 with Cider as the source. Close stale dome tabs first. Judge
  each formation and the shifts; record `npm run fps-log` per formation with the room off
  and on, and with and without streaks. Tune the count, point sizes and streaks from that.
- Success criteria: Joel signs off; the numbers are written here.
- Tests: manual, on the headset.
- Status: Not started (not a boat stage: the box has no headset)
