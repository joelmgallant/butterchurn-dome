# Implementation plan: phase 2, 3D scenes

Spec: `docs/superpowers/specs/2026-12-21-phase-2-scenes-design.md`

Every stage ends with `npm test`, `npm run typecheck`, `npm run build` and
`npm run check-page` passing, and one commit (or a few small ones). Update the status line
as each stage finishes. Delete this file when stage 7 is complete.

Already in place on this branch: the vendored Butterchurn build with `getAudioLevels()`,
`npm run check-page` (headless desktop check) and `npm run fps-log` (headset frame rate).

## Stage 1: Scene framework

- Goal: the scene contract in `src/web/scenes/`, the dome moved behind it, a scene manager
  with a pure reducer and fade-through-black transitions, the next-scene button (left Y,
  `S` on the flat page), and the `scene`, `auto` and `tunnel` URL options. The status
  element carries `data-scene`. `src/web/main.ts` stays under 200 lines; split it if needed.
- Success criteria: the page looks the same as before with `scene=dome`; pressing `S` runs
  a transition (with only the dome registered it fades out and back).
- Tests: scene manager reducer, URL options, controller and key mapping.
- Status: Not started

## Stage 2: Tunnel

- Goal: `scenes/tunnel.ts` per the spec, with the three speed settings.
- Success criteria: `npm run check-page -- "scene=tunnel"` passes; screenshot shows walls
  receding with the MilkDrop frame on them.
- Tests: any pure helper (for example scroll speed from the bass level and setting).
- Status: Not started

## Stage 3: Particle cloud

- Goal: `scenes/particles.ts`, about 40,000 points coloured from the frame in the vertex
  shader, size pulsing with bass.
- Success criteria: `npm run check-page -- "scene=particles"` passes.
- Tests: the point layout generator (seeded, deterministic, inside the shell).
- Status: Not started

## Stage 4: Waveform history and audio terrain

- Goal: the 128 by 64 waveform history data texture (one row uploaded per frame) and
  `scenes/terrain.ts` displaced by it, under a dimmed dome sky.
- Success criteria: `npm run check-page -- "scene=terrain"` passes.
- Tests: waveform reduction from 1024 to 128 samples; history row rotation.
- Status: Not started

## Stage 5: Floating shards

- Goal: `scenes/shards.ts`, about 40 panels as one instanced mesh, each with its own
  region of the frame, drifting and tilting with the mid and treble levels.
- Success criteria: `npm run check-page -- "scene=shards"` passes.
- Tests: the shard layout generator (seeded, deterministic, no panel inside the viewer's
  near zone).
- Status: Not started

## Stage 6: Scene change on song change

- Goal: a `{ "type": "track" }` message in `src/protocol`, forwarded (not cached) by the
  hub, and the page moving to the next scene when it arrives unless `auto=0`. The fake
  source sends one every 45 seconds so the check can see it. The plugin side is a separate
  change in the Butterchurn+ repository.
- Success criteria: with the fake source running the scene changes on its own; with
  `auto=0` it does not.
- Tests: wire format, hub forwarding, the manager's handling of a track event.
- Status: Not started

## Stage 7: Headset measurement and tuning

- Goal: frame rate per scene on the Quest 3 with `npm run fps-log`, counts reduced where a
  scene cannot hold frame rate, then Joel's look-and-comfort pass.
- Success criteria: each scene within a few frames of the dome's rate at 1536 px.
- Tests: manual, on the headset. Cannot be done on a build box.
- Status: Not started
