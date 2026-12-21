# Butterchurn Dome phase 2: 3D scenes

Date: 2026-12-21
Builds on: `2026-12-21-butterchurn-dome-design.md` (phase 1, signed off on the headset)

## Goal

Give the MilkDrop frame depth. Phase 1 wraps it on a sphere; phase 2 adds four scenes that
use the same live texture on real geometry and react to the audio, and lets the viewer
move between them.

## Decisions

| Question | Decision |
|---|---|
| Scenes | Dome (existing), tunnel, particle cloud, floating shards, audio terrain |
| Switching | A controller button steps to the next scene; the scene also changes when the song changes in Cider. Auto can be switched off |
| Who decides | The headset. Scenes are a headset concept; Cider still decides presets |
| Unasked UI | None. Nothing appears in the headset on a scene or preset change (phase 1 feedback) |

## Scene contract

Every scene is one module in `src/web/scenes/` that exports a factory:

```ts
interface SceneInputs {
  texture: THREE.Texture;       // the live MilkDrop frame
  waveform: THREE.DataTexture;  // recent audio history, newest row first
}
interface FrameInfo {
  seconds: number;              // time since the page started
  delta: number;                // seconds since the last frame
  levels: AudioLevels;          // bass, mid and treble, each about 1.0 at average loudness
  head: THREE.Vector3;          // viewer position in world space
}
interface DomeScene {
  readonly name: SceneName;
  readonly object: THREE.Object3D;
  update(frame: FrameInfo): void;
  dispose(): void;
}
```

A scene owns its geometry and materials and nothing else. It does not read the socket, the
controllers or the URL. That keeps each one small enough to hold in view and lets a later
phase (passthrough, standalone) reuse them unchanged.

## The scenes

- **Dome**: phase 1's sphere, moved behind the contract with no change in look.
- **Tunnel**: a long tube around the viewer, MilkDrop mirrored on the walls, scrolling
  towards the viewer and speeding up on bass, fading to black with distance. Forward motion
  can cause discomfort in VR, so the scroll speed is a setting: `tunnel=slow` (default),
  `tunnel=fast`, `tunnel=still`.
- **Particle cloud**: about 40,000 points in a shell around the viewer. Each point takes its
  colour from the MilkDrop frame at its own fixed texture coordinate, sampled in the vertex
  shader, and its size pulses with bass. Head movement gives real parallax; nothing moves the
  viewer.
- **Floating shards**: about 40 flat panels at different depths and angles, each showing its
  own region of the frame, drifting slowly and tilting with the mid and treble levels. One
  instanced mesh, one draw call. The layout comes from a seeded generator so it is stable
  and testable.
- **Audio terrain**: a ground plane displaced in the vertex shader by the waveform history
  texture, so the newest sound is nearest and older sound rolls away to the horizon, skinned
  with the MilkDrop frame under a dimmed dome as the sky.

## Audio inputs

- **Levels**: Butterchurn already computes bass, mid and treble for the presets each frame.
  The fork gains `getAudioLevels()` so scenes react to the same numbers the preset does.
- **Waveform history**: a 128 by 64 single-channel data texture. Each frame the mono
  waveform is reduced from 1024 to 128 samples (a pure function) and written as the newest
  row; one row is uploaded per frame.

## Scene manager

`src/web/sceneManager.ts` holds the current scene and runs transitions. The state machine
is a pure reducer (current scene, target scene, transition progress), tested without
three.js; a thin wrapper applies it to the scene graph.

- A transition fades the picture to black, swaps the scene object, and fades back: 0.5 s
  each way. Only one scene is ever drawn, so a transition costs nothing extra. A true
  crossfade would draw two scenes at once and is not worth the frame budget.
- Scenes are created on first use and kept, so later switches are instant.
- Order: dome, tunnel, particle cloud, floating shards, audio terrain, then around again.
  A song change picks the next scene in that order too, so it is predictable.
- A request during a transition replaces the target; it does not queue.

## Controls and options

| Input | Action |
|---|---|
| Left Y | next scene |
| `S` (flat page) | next scene |

Phase 1's buttons are unchanged. New URL parameters: `scene` (the starting scene, default
`dome`), `auto` (`auto=0` turns off the change on song change), `tunnel` (above).

## Song changes

The plugin's song watcher already detects a new track. It will also send
`{ type: "track" }` to the relay, whether or not the plugin's own "on song change" preset
trigger is on. The relay forwards it to viewers and does not cache it. The protocol version
stays at 1: the message is additive, an old relay ignores it, and an old plugin simply
never sends it.

## Frame budget

Phase 1 holds 87 to 90 fps at 1536 px on all but the heaviest presets, so MilkDrop itself
uses most of the frame. Each scene must add little: one or two draw calls, no per-frame
geometry uploads beyond the one waveform row, no post-processing.

The remote frame-rate logger used in phase 1 becomes `npm run fps-log` (it reads the page
over the Quest browser's debug port and reports per preset). It gains the scene name, so
each scene gets a measured number on the headset before it counts as done. A scene that
cannot hold frame rate gets its counts reduced (points, panels, mesh size) rather than
shipped slow.

## Testing

- Unit tests: scene manager reducer, waveform reduction, shard layout generator, URL
  options, controller mapping, the `track` message in the wire format and the hub.
- Desktop check: each scene in headless Chrome with the fake source, screenshots reviewed.
- Headset check: frame rate per scene with `npm run fps-log`, then Joel's eyes for look and
  comfort, the tunnel in particular.

## Build order

1. Fork: `getAudioLevels()`. Page: the scene contract, the dome moved behind it, the scene
   manager, the button and URL options. No visible change yet.
2. Tunnel.
3. Particle cloud.
4. Waveform history texture, then audio terrain.
5. Floating shards.
6. Song-change message in the plugin, relay and page.
7. `npm run fps-log`, headset measurements, tuning.

Each step ends with tests passing and a desktop check, so the work can stop after any step
with a working build.

## Out of scope

Passthrough, standalone audio, a scene picker menu, per-scene settings in the headset, and
the phase 1 gaps (extra image textures, Quest browser tab pile-up, splitting the plugin's
controller). They stay on the list for later.
