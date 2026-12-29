# Butterchurn Dome phase 3: the room view

Date: 2026-12-29
Builds on: `2026-12-21-phase-2-scenes-design.md` (phase 2, signed off on the headset 2026-12-29)

## Goal

Put the visuals in the viewer's real room. Phase 2 gave the MilkDrop frame depth in full VR;
phase 3 adds a mixed-reality view that can be switched on and off mid-session, and three
particle scenes made to sit in a room. The particle cloud was the favourite of phase 2, so
the new scenes are all particles.

## Decisions

| Question | Decision |
|---|---|
| Direction | Passthrough built around particles (Joel, 2026-12-29) |
| Shape | A room toggle on every scene first, then room scenes |
| Room scenes | Orb, fountain and vortex: all three |
| Starting view | Full VR, as today. The room shows only when asked for |
| Unasked UI | None. No prompt, label or panel appears on a toggle or scene change |
| Repos touched | The dome repo only. Plugin, relay, wire format and the Butterchurn fork are unchanged |

## Session

Full VR (`immersive-vr`) and mixed reality (`immersive-ar`) are separate WebXR session types
and a page cannot move between them without ending the session. So the page asks for one
kind and fakes the other:

- The enter button requests `immersive-ar` when the browser supports it, and falls back to
  `immersive-vr` when it does not. three.js already creates the XR layer with an alpha
  channel, so no renderer option changes for the headset; the flat page stays opaque.
- "Full VR" inside a mixed-reality session is a black backdrop: a sphere around the head,
  drawn before the scene, the same construction as the fade curtain. Its opacity is the one
  number that says how much of the room shows.
- In an `immersive-vr` fallback session and on the flat page there is no room to show. The
  toggle still changes state, so behaviour is the same everywhere, but the backdrop stays
  black.
- The reference space changes from `local` to `local-floor`, so the floor is at height 0
  and the fountain can stand on it. The existing scenes anchor to the head position, which
  is reported in the same space, so they should not move; stage 1 checks that they do not.

## Room toggle

One module, `roomView.ts`, holds the state as a pure reducer: a target (room or VR) and a
current amount from 0 (black) to 1 (room fully visible) that moves toward the target over
0.5 s. `main.ts` feeds it time and the toggle action and hands the amount to the backdrop
and to the scenes.

Controls:

| Input | Action |
|---|---|
| Left trigger | Toggle the room |
| `R` on the flat page | Toggle the room (state only, nothing to see) |
| `room=1` in the address | Start with the room showing |

How each existing scene looks with the room showing:

| Scene | Treatment |
|---|---|
| Particles | Unchanged. Additive points with no background of their own |
| Shards | Unchanged. Solid pieces floating in the room |
| Dome, tunnel, terrain | See-through by brightness: alpha goes from 1 to the brightest colour channel as the room amount goes from 0 to 1, so bright parts glow over the room and dark parts show it |

The scene contract gains one field, `FrameInfo.room` (0 to 1). A scene that does nothing
with it is still correct. The brightness-to-alpha step is one shared shader chunk used by
the three scenes that need it, not three copies.

## Room scenes

All three colour each point from its own spot in the live MilkDrop frame, exactly as the
particle cloud does. Motion is computed in the vertex shader from per-point attributes
written once at creation plus two uniforms (time, smoothed bass), so there is no per-frame
work on the processor and no buffer uploads.

| Scene | Placement | Motion | Starting count |
|---|---|---|---|
| `orb` | Centre 1.5 m ahead of the viewer at chest height (1.2 m above the floor), 0.5 m radius | Points sit in a thin shell; each moves along its radius by the waveform texture sampled at its latitude; the whole radius swells with bass | 15,000 |
| `fountain` | Base on the floor 2 m ahead | Each point loops through a ballistic arc: launch direction, speed and phase are per-point; height scales with smoothed bass; points fade out near the end of the loop so the reset is not visible | 20,000 |
| `vortex` | Centred on the viewer, 0.8 m to 3.5 m out, about 1.5 m thick | Each point orbits the vertical axis, inner points faster; a slow vertical bob; bass widens the disc slightly | 30,000 |

Counts start below the 40,000 the particle cloud holds at frame rate, because passthrough
has an unmeasured cost. They are named constants and the first thing to change after
measuring.

"Ahead" is fixed when the scene is swapped in, from the head position and the direction the
viewer is facing at that moment, flattened to the horizontal. `FrameInfo` gains `forward`
(a horizontal unit vector) for this, and `anchor.ts` gains a variant that places an object
on the floor or at a height ahead of the viewer instead of on the head.

Scene order becomes: dome, tunnel, particles, shards, terrain, orb, fountain, vortex. Next
scene and song changes step through all eight, in either view. The `scene=` address option
accepts the three new names.

## Structure

- `scenes/pointSprite.ts`: the point-size and soft-disc shader code and the viewport-height
  hook, moved out of `particles.ts` and used by all four particle scenes.
- `scenes/orbLayout.ts`, `fountainLayout.ts`, `vortexLayout.ts`: pure functions from a seed
  and a count to typed arrays, like `particleLayout.ts`.
- `scenes/fountainMotion.ts`, `vortexMotion.ts`: the motion as pure TypeScript functions
  that mirror the shader maths, so the arcs and orbits are tested without a GPU.
- `scenes/orb.ts`, `fountain.ts`, `vortex.ts`: the scenes.
- `roomView.ts` and `backdrop.ts` as above.
- `controls.ts`: one new action, `toggleRoom`, bound to the left trigger and `R`.
- `main.ts` is 124 lines and gains the room wiring. If it passes 200 it is split; the
  session setup (button, reference space, fallback) is the natural piece to move out.

## Testing

- Unit tests (vitest) for the room reducer, the new control binding, every layout
  (counts, bounds, determinism from the seed) and the motion functions (a fountain point
  starts and ends at the base, never goes below the floor; a vortex point keeps its radius).
- `npm run check-page` covers all eight scenes in shared and copy mode and toggles the room
  on the flat page to prove nothing breaks. It cannot show passthrough.
- The headset is the only place blending and frame rate can be judged. `npm run fps-log`
  records each scene with the room off and on, and the numbers are written into the plan
  before sign-off. Phase 2 skipped that record; phase 3 does not.

## Risks and the order they are retired

1. **Blending over the room.** Additive points are expected to read as light in the air in
   the Quest browser's alpha-blend compositing, but this has not been seen. Stage 1 is a
   minimal check: mixed-reality session, backdrop off, the existing particle cloud.
2. **Frame rate with passthrough.** Unknown. Measured in stage 1 before anything is built
   on it. If the cloud cannot hold frame rate with the room showing, counts and the render
   size are revisited before the new scenes are written.
3. **Floor reference space.** Changing to `local-floor` could shift existing scenes. Checked
   in stage 1 on the headset and in the page check.

## Build order

Each stage ends with tests passing and a page check, so work can stop after any stage with
a working build.

1. Mixed-reality session, backdrop, `local-floor`; headset check of blending, frame rate
   and scene positions.
2. Room toggle: reducer, control, fade, `FrameInfo.room`, see-through treatment for dome,
   tunnel and terrain.
3. Shared point-sprite code, forward-facing anchor, orb.
4. Fountain.
5. Vortex.
6. Headset pass with recorded frame rates per scene, room off and on.

## Out of scope

Hand tracking, particles that land on real surfaces (room planes or meshes), hiding
particles behind real objects (depth), a standalone mode with no Mac, a scene picker menu,
and the open gaps from earlier phases (extra image textures, Quest browser tab pile-up,
splitting the plugin's controller). They stay on the list for later.

## Sign-off

2026-12-29: Joel ran the build on the Quest 3 with Cider as the source and signed it off
("it's great"). Frame rate was judged by eye in the headset. The `npm run fps-log` record
per scene was not taken: the one attempt logged nothing, most likely because two dome tabs
were open in the Quest browser and the logger watched the one not in use. Scene placement
after the move to `local-floor`, and the fountain's footing on the real floor, were not
asked about separately. Particle counts and motion constants are still the first guesses.
