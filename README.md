# Butterchurn Dome

MilkDrop as a surround dome in a Quest 3, driven by the music playing in Cider on the Mac.
The headset runs a WebXR page; the Butterchurn+ Cider plugin feeds it audio and presets
through a small relay. The same live frame can also be shown as four 3D scenes.

Design: [phase 1, the dome](docs/superpowers/specs/2026-12-21-butterchurn-dome-design.md) and
[phase 2, the 3D scenes](docs/superpowers/specs/2026-12-21-phase-2-scenes-design.md)

## Run it

```sh
npm install     # once
dome            # build, start the relay, link the headset, open the page
```

`dome` is `scripts/dome.sh` (also `npm run dome`, or the wrapper at `~/dotfiles/bin/dome`).
It leaves the relay running in the background on http://127.0.0.1:7333.

| Command | What it does |
|---|---|
| `dome` | build the page, start the relay if needed, link the headset over ADB, open the page in the Quest browser |
| `dome headset` | only relink the headset and reopen the page |
| `dome status` | relay and headset link state |
| `dome logs` | follow the relay log |
| `dome stop` | stop the relay |
| `dome "hud=1&res=2048"` | same as `dome`, with URL parameters for the page |

Then give it a source, one of:

- **Cider**: the Butterchurn+ plugin from its `headset-broadcast` branch
  (`yarn install-local`, restart Cider). Turn on **Broadcast to headset** in the plugin
  settings and start the visualizer.
- **No Cider**: `npm run fake` sends a synthetic beat and stock presets, and announces a new
  song every 45 seconds.

On the headset, press **Enter VR**. On the desktop, open http://localhost:7333: drag to
look, `N` next, `P` previous, `S` next scene, `H` info panel.

### The headset link

The page reaches the relay through `adb reverse`, so the headset needs an ADB link:

- Plug the headset in once after each headset reboot and run `dome`. It also brings up
  Wi-Fi ADB, so the cable can come out afterwards.
- If the visuals freeze on one preset, the link dropped. Run `dome headset`.

## Headset controls

| Input | Action |
|---|---|
| Right A or right trigger | next preset |
| Right B | previous preset |
| Left X | info panel (preset, link state, frame rate) |
| Left Y | next scene |

Preset requests go to Cider's cycler, which still makes every decision. Scenes are the
headset's own: Cider knows nothing about them.

## Scenes

Every scene shows the same live MilkDrop frame and moves with the same bass, mid and treble
levels the preset reacts to.

| Scene | `scene=` | What it is |
|---|---|---|
| Dome | `dome` | the frame mirror-tiled on a sphere around the viewer |
| Tunnel | `tunnel` | a long tube with the frame on its walls, sliding past faster on bass and fading to black with distance |
| Particle cloud | `particles` | about 40,000 points around the viewer, each coloured from its own spot in the frame, swelling with bass |
| Floating shards | `shards` | about 40 panels at different depths, each showing its own part of the frame, drifting and tilting with mid and treble |
| Audio terrain | `terrain` | a ground shaped by the last moments of the waveform, newest at the viewer's feet, under a dimmed dome |

Left Y, or `S` on the desktop, steps through them in that order and wraps round. The picture
fades to black, the scene is swapped, and it fades back: half a second each way. Pressing
again during a change picks a new destination; presses do not queue.

The scene also steps on when the song changes in Cider (the plugin sends a `track` message
when a new song starts). Open the page with `auto=0` to keep the scene until the button is
pressed. Nothing is shown in the headset when the scene or the preset changes.

## URL parameters

| Parameter | Default | Meaning |
|---|---|---|
| `res` | `1536` | Butterchurn render size in pixels, 512 to 4096 |
| `tiles` | `4x2` | mirrored copies of the frame, across by down |
| `copy` | off | `copy=1` uploads Butterchurn's canvas each frame instead of sharing a GL context |
| `hud` | off | `hud=1` starts with the info panel showing |
| `scene` | `dome` | the scene to start in: `dome`, `tunnel`, `particles`, `shards` or `terrain`; any other name means `dome` |
| `auto` | on | `auto=0` stops the scene changing when the song changes |
| `tunnel` | `slow` | how fast the tunnel walls pass: `slow`, `fast` or `still`. Forward motion in VR does not suit everyone |

`tiles` also sets the tiling of the particle cloud and of the terrain's sky.

To compare the two render paths on the headset, open `?hud=1` and `?hud=1&copy=1` and read
the frame rate from the panel.

## Development

```sh
npm test            # unit tests
npm run typecheck
npm run dev         # page with hot reload on :5173, proxied to a running relay
npm run build && npm run check-page -- "scene=tunnel" "scene=terrain&copy=1"
npm run fps-log     # frame rate on the headset, per scene and preset
```

`check-page` opens each view in headless Chrome against its own relay and fake source, fails
on a console error, a black picture, or a preset, scene or song change that does not happen,
and leaves screenshots in `artifacts/`. On a machine without a GPU, set `DOME_SOFTWARE_GL=1`.

Each scene is one module in `src/web/scenes/` behind the contract in `types.ts`, listed in
`registry.ts`; `src/web/sceneManager.ts` runs the transitions.

The Butterchurn build in `vendor/` comes from a fork; see [vendor/README.md](vendor/README.md).

The relay listens on loopback only. Do not expose it on the LAN: any client can connect as
the source, and preset equations run in the page.
