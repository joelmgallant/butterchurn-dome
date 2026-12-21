# Butterchurn Dome

MilkDrop as a surround dome in a Quest 3, driven by the music playing in Cider on the Mac.
The headset runs a WebXR page; the Butterchurn+ Cider plugin feeds it audio and presets
through a small relay.

Design: [docs/superpowers/specs/2026-12-21-butterchurn-dome-design.md](docs/superpowers/specs/2026-12-21-butterchurn-dome-design.md)

## Run it

```sh
npm install
npm run build
npm start          # relay and page on http://127.0.0.1:7333
```

Then give it a source, one of:

- **Cider**: install the Butterchurn+ plugin from its `headset-broadcast` branch
  (`yarn install-local`, restart Cider), turn on **Broadcast to headset** in the plugin
  settings and start the visualizer.
- **No Cider**: `npm run fake` sends a synthetic beat and stock presets.

And open the page:

- **Desktop**: http://localhost:7333. Drag to look, `N` next, `P` previous, `H` info panel.
- **Quest**: connect the headset over ADB, then `npm run headset`. It forwards the port,
  opens the page in the Quest browser, and you press **Enter VR**.

## Headset controls

| Input | Action |
|---|---|
| Right A or right trigger | next preset |
| Right B | previous preset |
| Left X | info panel (preset, link state, frame rate) |

Preset requests go to Cider's cycler, which still makes every decision.

## URL parameters

| Parameter | Default | Meaning |
|---|---|---|
| `res` | `1536` | Butterchurn render size in pixels, 512 to 4096 |
| `tiles` | `4x2` | mirrored copies of the frame, across by down |
| `copy` | off | `copy=1` uploads Butterchurn's canvas each frame instead of sharing a GL context |
| `hud` | off | `hud=1` starts with the info panel showing |

To compare the two render paths on the headset, open `?hud=1` and `?hud=1&copy=1` and read
the frame rate from the panel.

## Development

```sh
npm test            # unit tests
npm run typecheck
npm run dev         # page with hot reload on :5173, proxied to a running relay
```

The Butterchurn build in `vendor/` comes from a fork; see [vendor/README.md](vendor/README.md).

The relay listens on loopback only. Do not expose it on the LAN: any client can connect as
the source, and preset equations run in the page.
