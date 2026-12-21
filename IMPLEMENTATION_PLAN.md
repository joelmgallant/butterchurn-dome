# Implementation plan

Spec: `docs/superpowers/specs/2026-12-21-butterchurn-dome-design.md`

## Stage 1: Butterchurn fork, shared GL context

- Goal: `opts.gl` mode with `getOutputTexture()`, null output canvas allowed.
- Success criteria: fork builds; the page renders from the shared texture.
- Tests: desktop check in stage 4.
- Status: Complete (fork branch `shared-gl-context`, commit 5a6c1e0)

## Stage 2: Wire format and relay hub

- Goal: `src/protocol`, `src/relay/hub.ts`, `src/relay/main.ts`.
- Success criteria: hub rules from the spec hold; relay serves the page and both sockets.
- Tests: `tests/protocol.test.ts`, `tests/hub.test.ts`.
- Status: Complete

## Stage 3: Headset page

- Goal: dome, shared and copy render modes, link client, controls, info panel.
- Success criteria: typecheck and build pass; pure parts are unit tested.
- Tests: `tests/controls.test.ts`, `tests/config.test.ts`.
- Status: Complete

## Stage 4: Desktop end-to-end check

- Goal: relay + fake source + page in Chrome.
- Success criteria: MilkDrop visible on the dome in both modes, presets change on intent.
- Tests: headless Chrome with the fake source, both render modes; the plugin's broadcast module against the real relay.
- Status: Complete

## Stage 5: Butterchurn+ plugin broadcast

- Goal: broadcast module, setting, controller wiring on branch `headset-broadcast`.
- Success criteria: plugin tests, typecheck and build pass.
- Tests: plugin Vitest suite.
- Status: Complete (plugin branch `headset-broadcast`, commit 6abd068; installed into Cider, needs a Cider restart)

## Stage 6: Headset check

- Goal: run on the Quest 3 with Cider as the source.
- Success criteria: steady frame rate at the default resolution; controls work.
- Tests: manual, on the headset.
- Status: Not started
