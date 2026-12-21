# Butterchurn Dome: design

Date: 2026-12-21

## Goal

Show MilkDrop (Butterchurn) as a surround dome in a Quest 3 headset, driven by the music
playing in Cider on the Mac. Phase 1 proves two things: a render path with no per-frame
copies, and a live link from the Butterchurn+ Cider plugin to the headset.

## Decisions (phase 1)

| Question | Decision |
|---|---|
| Audio source | Cider on the Mac, through the Butterchurn+ plugin |
| What you see | Surround dome: the MilkDrop frame tiled on a sphere around the viewer |
| Who picks presets | Cider. The plugin's cycler stays the single arbiter; the headset mirrors it |
| Headset controls | Next and previous are sent back to the plugin's cycler as requests |
| Platform | WebXR page in the Quest browser, no APK |
| Transport | A small relay on the Mac; plugin and headset both connect to it as clients |

## Parts

Three repositories change.

1. **Butterchurn fork** (`joelmgallant/butterchurn`, branch `shared-gl-context`).
   `createVisualizer(null, null, { gl })` draws with the host's WebGL2 context and renders
   the final pass into a texture, returned by `getOutputTexture()`. A null output canvas
   skips the 2D copy. The built bundle is vendored here as `vendor/butterchurn.js`.
2. **This repository.**
    - `src/protocol`: the wire format, shared by the relay, the page and the fake source.
    - `src/relay`: a Node process that serves the built page and runs the WebSocket hub.
    - `src/web`: the headset page (three.js, WebXR).
    - `src/dev/fake-source.ts`: a stand-in for Cider, for development without the plugin.
3. **Butterchurn+ plugin** (`cider-butterchurn`, branch `headset-broadcast`). One
   broadcast module samples Cider's audio and forwards preset loads. It is off by default
   and switched on in the plugin settings.

## Wire format (protocol version 1)

Sockets: `/ws/source?v=1` (the plugin) and `/ws/viewer?v=1` (a headset or browser tab).

| Direction | Kind | Content |
|---|---|---|
| source to viewers | binary, 3073 bytes | tag byte `1`, then 1024 bytes each of mono, left and right time-domain samples (0 to 255, silence is 128), as Butterchurn's `render({ audioLevels })` expects |
| source to viewers | JSON | `{ type: "preset", name, blend, preset }` with the whole preset object, so the headset bundles no preset pack and cannot drift from the plugin |
| viewer to source | JSON | `{ type: "intent", intent: "random" \| "prev" }` |
| relay to viewers | JSON | `{ type: "source", connected }` |

Relay rules: one source at a time (a new one replaces the old); the last preset is cached
and replayed with blend 0 to a viewer that joins late; an audio frame is dropped for a
viewer whose send buffer is over 256 KB; anything that fails validation is ignored.

## Render path

- The page creates one three.js renderer. In the default mode Butterchurn shares its GL
  context and three.js samples Butterchurn's output texture directly: no copies.
- GL state is reset before and after every Butterchurn call, and the render target (the XR
  framebuffer while presenting) is restored afterwards.
- Presets are loaded on the JavaScript equation path so all GL work in a load is
  synchronous and stays inside that guard.
- `?copy=1` keeps Butterchurn on its own context and uploads its canvas each frame. It
  exists to measure the difference on the headset and as a fallback.
- The dome is a sphere that follows the head, so it has no parallax. The frame is tiled
  with mirroring, 4 across and 2 down by default, so each tile covers 90 degrees. At the
  default 1536 pixel render size that is about 17 pixels per degree (2048 gives about 23,
  close to the Quest 3 panel, but does not hold 90 fps). Mirroring removes the seam.
- URL parameters: `res` (512 to 4096), `tiles` (for example `4x2`), `copy`, `hud`.

## Headset controls

| Input | Action |
|---|---|
| Right A or right trigger | next preset (the cycler's `random`) |
| Right B | previous preset |
| Left X | show or hide the info panel (preset, link state, frame rate). It never appears on its own |

The flat page (desktop) uses drag to look, `N` and `P` for presets and `H` for the panel.

## Failure handling

- Relay not reachable: the page retries every 2 seconds and renders silence.
- Plugin not connected or stopped: the page shows "waiting for Cider" and renders silence
  on the last preset.
- A preset that fails to load on the headset is logged and skipped; the last one keeps
  running.
- Plugin side: the socket reconnects every 3 seconds while broadcasting is on, and a
  backed-up socket drops audio frames rather than queueing them.

## Security

The relay binds to 127.0.0.1 only. The headset reaches it through `adb reverse`, which
also gives the page a secure context (`localhost`) for WebXR. Any local process can
connect as a source, and preset equations are executed by Butterchurn in the page, so the
relay must not be exposed on the LAN without adding authentication first.

## Testing

- Unit tests (Vitest): wire format, relay hub rules, controller mapping, URL configuration.
- Desktop check: relay plus fake source, page opened in Chrome, both render modes.
- Headset check (manual): frame rate at the default resolution in both modes, comfort,
  controls. This is the one result the design cannot predict.

## Known gaps in phase 1

- Butterchurn's extra image textures are not sent, so presets that sample them look
  different from the Mac.
- The plugin samples audio on a timer. If Cider's window is hidden and the app throttles
  timers, the feed will slow down.

## Later phases (alternatives kept open)

- **3D scenes**: MilkDrop as a texture on real geometry (tunnel walls, sky, particles).
  The dome is one consumer of the output texture; other scenes can replace it.
- **Passthrough**: additive blending over the room in mixed reality.
- **Headset decides**: run the cycler and beat detector on the headset, with Cider sending
  audio and track changes only. The cycler is already a pure module in the plugin.
- **Standalone**: files and microphone on the headset with no Mac. Only the audio source
  changes; `render()` takes the same three arrays.
- **WebRTC transport**: puts real audio in the headset; replaces the relay's forwarding
  behind the same message format.
- **Native projectM**: reference only (verygoodplugins/ProjectM-Android PR 2).
