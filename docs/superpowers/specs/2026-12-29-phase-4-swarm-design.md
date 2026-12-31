# Butterchurn Dome phase 4: the swarm

Date: 2026-12-29
Builds on: `2026-12-29-phase-3-room-view-design.md` (phase 3, signed off on the headset 2026-12-29)

## Goal

More variation in the particles. Today there are four particle scenes that share a material
and nothing else; each is a fixed shape, every point is the same soft dot, and only bass
drives anything. Phase 4 makes them one swarm that flows between eight formations, moves
with all three audio bands, and has points that differ in size, twinkle and streak.

## Decisions

| Question | Decision |
|---|---|
| Kinds of variation | Motion, music response, look and shape-shifting: all four (Joel, 2026-12-29) |
| When the swarm shifts | On request (next scene, song change) and on its own at big musical moments |
| New formations | Spiral galaxy, ribbons, rain and ring: all four |
| Unasked UI | None, as before. A shift is the picture changing, not a label or panel |
| Repos touched | The dome repo only. Plugin, relay, wire format and vendored Butterchurn unchanged |

## One swarm, eight formations

`particles` (the cloud), `orb`, `fountain` and `vortex` stop being separate scenes with
their own geometry. They become formations of one swarm: one `THREE.Points`, one material,
one set of per-point attributes. `galaxy`, `ribbons`, `rain` and `ring` are four more.

Scene order becomes: dome, tunnel, shards, terrain, particles, orb, fountain, vortex,
galaxy, ribbons, rain, ring. Every formation is still a scene name: `scene=` accepts all
twelve and the next-scene control steps through all twelve. The difference is the
transition:

- Between two formations the swarm stays on screen and the points flow to their new places.
  No curtain.
- Between a formation and any other scene, in either direction, the fade through black is
  unchanged.

### How a point knows where to be

Each point carries, written once: its spot in the MilkDrop frame (so a point keeps its
colour identity through every shift) and a few seeded random numbers. Every formation is a
function from those seeds, the clock and the audio uniforms to a position and a brightness.
The functions live in one vertex shader. Each has a twin in plain TypeScript that the
shader is written from, so every formation is tested without a GPU, as the fountain and
vortex are today.

The material has `fromFormation`, `toFormation` and `shiftProgress`. Outside a shift only
one formation is evaluated. During a shift both are, and the position is a blend, eased,
with each point starting a little earlier or later by one of its seeds so the swarm reads
as a flock and not a slide. A shift takes 2 s. A request that arrives during a shift waits
for it to finish; only the latest waiting request is kept.

### Where the swarm sits

Swarm space is fixed when the swarm is swapped in (or placed again on entering or leaving
the headset): the origin is the floor under the viewer, -z is the way they were facing. It
does not move on a shift, so nothing jumps. Formations place themselves in that space:

| Formation | Placement and shape | Own motion |
|---|---|---|
| `particles` | Shell round the viewer's head, 1.5 m to 6 m | None of its own; the shared drift carries it |
| `orb` | Ball of 0.5 m radius, 1.5 m ahead at 1.2 m | Waveform pushes points along their radius |
| `fountain` | Base on the floor 2 m ahead | Ballistic loops, fading at the end of each |
| `vortex` | Disc round the viewer, 0.8 m to 3.5 m, 1.5 m thick | Orbit, inner points faster |
| `galaxy` | Spiral arms, 1.2 m radius, centre 2.5 m ahead at 1.4 m, tilted about 60 degrees towards the viewer | Turns slowly; bass tightens and loosens the arms |
| `ribbons` | Four long bands weaving through the space round and above the viewer | Bands travel and ripple with the waveform |
| `rain` | A column 4 m across and 3 m tall round the viewer | Points fall and reappear at the top, fading in and out at the ends; a beat makes them hang |
| `ring` | Hoop of 2 m radius round the viewer at 1.2 m | The waveform runs round it, lifting points like a circular equaliser |

The first four keep the shapes and constants they have today. One count serves all eight:
30,000 to start, a named constant, tuned on the headset. The orb had 15,000 and will look
denser.

## Shifting on its own

A pure detector watches the audio levels on the headset and reports a big moment: overall
level jumps well above its recent average after at least 4 s below it (a drop after a quiet
stretch). On a big moment, while a formation is showing, the swarm shifts to a different
formation chosen at random. At most one such shift every 20 s. Steady loud music, steady
quiet music and silence never trigger it. `shift=0` in the address turns it off, as
`auto=0` does for song changes. It never moves the viewer out of or into the swarm.

## Motion and music response

Layered on every formation, in the shared shader:

| Band | Drives |
|---|---|
| Bass | Each formation's reach (as today), and a ripple: on each hard beat a wave travels outward from the swarm's centre and pushes the points it passes |
| Mid | The drift: every point is carried a few centimetres along smooth swirling currents; mids set how fast the currents move |
| Treble | Twinkle: points flash brighter, more of them and brighter with more treble |

Beats come from a second pure detector on the bass level (above its running average by a
margin, with a minimum gap). Both detectors and the band smoothing are plain functions over
`AudioLevels` and elapsed time. Nothing changes in what Cider sends.

## Look

- **Sizes.** A per-point multiplier from its seed: most points small, a few large.
- **Twinkle.** As above; each point has its own phase.
- **Streaks.** A point moving fast across the view is drawn stretched along its direction
  of travel. The shader finds the direction by evaluating the point a moment earlier. This
  costs a second evaluation per point and more pixels per point, so it is the frame-rate
  gamble of the phase: it is built last, sits behind `streaks=0` in the address and a named
  constant, and is cut back or dropped if the headset cannot hold frame rate.

## Structure

- `scenes/swarm.ts`: the scene. `scenes/swarmShader.ts`: the shader assembled from chunks.
- `scenes/formations/`: one module per formation holding its TypeScript reference function
  and its GLSL chunk side by side, plus `seeds.ts` for the per-point attributes.
- `scenes/swarmShift.ts`: the shift state as a pure reducer (from, to, progress, waiting).
- `scenes/swarmMotion.ts`: drift, ripple, twinkle and size as reference functions.
- `beat.ts`, `moment.ts`: the two detectors.
- `sceneManager.ts`: a step between two formations asks the swarm to shift and skips the
  curtain. It is 157 lines; the flow path goes in its own module if it would pass 200.
- `particles.ts`, `orb.ts`, `fountain.ts`, `vortex.ts` and the layout and motion modules
  only they use are removed once the swarm replaces them. Their maths moves, with its
  tests, into the formation modules.
- `scripts/fps-log.mjs`: watch whichever dome tab is presenting, not the first one found
  (the phase 3 log came back empty with two dome tabs open), and log the formation.

## Testing

- Unit tests for every formation's reference function (bounds, determinism, its own
  motion), the shift reducer, drift, ripple, twinkle and size functions, both detectors
  (fires on a drop after quiet; silent on steady loud, steady quiet and silence; respects
  the minimum gaps), and the scene manager's flow path.
- `npm run check-page` opens every formation, and checks one shift between two formations
  (the picture stays lit throughout, no curtain) and one step out of the swarm (curtain).
- Headset: `npm run fps-log` per formation, room off and on, with and without streaks,
  written into the plan before sign-off.

## Risks

1. **Streaks and frame rate.** Described above. Last to be built, first to be cut.
2. **A heavier vertex shader.** Eight formations in one shader, two evaluated during a
   shift, three with streaks. Measured on the headset; the count is the lever.
3. **One count for all formations.** Shapes tuned for other counts may look too dense or
   too thin. Point size per formation is the lever before the count.
4. **Shader and reference drifting apart.** The TypeScript twin is only a reference. The
   page check catches a formation that is black or off screen, not one that is subtly
   wrong; the headset pass is where shapes are judged.

## Build order

Each stage ends with tests passing and a page check.

1. The swarm with the four existing formations, and shifting on request.
2. Drift, ripple and the three-band response; the beat detector.
3. Sizes and twinkle.
4. Galaxy, ribbons, rain, ring.
5. Shifting at big moments; the moment detector; `shift=0`.
6. Streaks; `streaks=0`.
7. Headset pass with frame rates logged.

## Out of scope

Hand tracking, particles that land on or hide behind real things, a standalone mode with
no Mac, a scene picker menu, tuning the phase 3 constants beyond what the swarm needs, and
the older open gaps (extra image textures, Quest browser tab pile-up, splitting the
plugin's controller).

## Sign-off

2026-12-31: Joel ran the build on the Quest 3 with Cider as the source and signed it off
("that seems excellent"), and accepted the frame rates below as they are.

`npm run fps-log`, 255 s in VR, 1536 px shared mode, streaks on throughout. Most of the
run (162 s) was in the dome, so each formation has only a few seconds behind its number.

| Scene | Seconds | Average fps | Lowest |
|---|---|---|---|
| dome | 162 | 90 | 68 |
| tunnel | 2 | 89 | 88 |
| shards | 2 | 80 | 69 |
| terrain | 14 | 89 | 75 |
| particles | 3 | 80 | 60 |
| orb | 24 | 90 | 89 |
| fountain | 5 | 90 | 90 |
| vortex | 8 | 90 | 89 |
| galaxy | 9 | 89 | 88 |
| ribbons | 8 | 90 | 90 |
| rain | 10 | 46 | 45 |
| ring | 8 | 73 | 43 |

Open, not chased further at Joel's choice:

- Rain logged 45 fps for all of its 10 s, on a single preset ("suksma - gaeomaentaec - log
  smell 2 - steaming wienies2"). The ring also read 45 on that preset and 90 on another, so
  the run does not say whether the cost is rain, the preset, or both.
- Nothing was logged with `streaks=0`, so what streaks cost is unmeasured.
- Room on and off read the same wherever both were logged.
- The count, point sizes and motion constants are still the first guesses.
- The page check's shift test failed once on the Mac (galaxy to ribbons "went black" on two
  dark presets) and passed on every rerun; it is touchy on dark presets.
