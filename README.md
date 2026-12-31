# Butterchurn Dome

MilkDrop as a surround dome in a Quest 3, driven by the music playing in Cider on the Mac.
The headset runs a WebXR page; the Butterchurn+ Cider plugin feeds it audio and presets
through a small relay. The same live frame can also be shown as three other 3D scenes and as
a swarm of points that flows between formations, and the real room can be switched in behind
any of them.

Design: [phase 1, the dome](docs/superpowers/specs/2026-12-21-butterchurn-dome-design.md),
[phase 2, the 3D scenes](docs/superpowers/specs/2026-12-21-phase-2-scenes-design.md),
[phase 3, the room view](docs/superpowers/specs/2026-12-29-phase-3-room-view-design.md) and
[phase 4, the swarm](docs/superpowers/specs/2026-12-29-phase-4-swarm-design.md)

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
look, `N` next, `P` previous, `S` next scene, `R` room, `H` info panel.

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
| Left trigger | show or hide the real room |

Preset requests go to Cider's cycler, which still makes every decision. Scenes are the
headset's own: Cider knows nothing about them.

## Scenes

Every scene shows the same live MilkDrop frame and moves with the same bass, mid and treble
levels the preset reacts to.

| Scene | `scene=` | What it is |
|---|---|---|
| Dome | `dome` | the frame mirror-tiled on a sphere around the viewer |
| Tunnel | `tunnel` | a long tube with the frame on its walls, sliding past faster on bass and fading to black with distance |
| Floating shards | `shards` | about 40 panels at different depths, each showing its own part of the frame, drifting and tilting with mid and treble |
| Audio terrain | `terrain` | a ground shaped by the last moments of the waveform, newest at the viewer's feet, under a dimmed dome |
| The swarm | see below | 30,000 points of light, each coloured from its own spot in the frame, in one of several formations |

Left Y, or `S` on the desktop, steps through them in that order and wraps round. The picture
fades to black, the scene is swapped, and it fades back: half a second each way. Pressing
again during a change picks a new destination; presses do not queue.

The scene also steps on when the song changes in Cider (the plugin sends a `track` message
when a new song starts). Open the page with `auto=0` to keep the scene until the button is
pressed. Nothing is shown in the headset when the scene or the preset changes.

### The swarm

The swarm is one cloud of points that takes a formation. Every formation is a scene name of
its own, after the four scenes above in the order below, so `scene=` and the next-scene
control reach each of them.

| Formation | `scene=` | What it is |
|---|---|---|
| Cloud | `particles` | a shell of points round the viewer's head, 1.5 m to 6 m out, swelling with bass |
| Orb | `orb` | a ball half a metre in radius, 1.5 m ahead at chest height; the waveform ripples round it and bass swells it |
| Fountain | `fountain` | points rising from the floor 2 m ahead and falling back, higher on bass |
| Vortex | `vortex` | a slow disc turning round the viewer at head height, the inner points faster |
| Galaxy | `galaxy` | spiral arms 1.2 m in radius, 2.5 m ahead and tipped to face the viewer, turning slowly; bass winds the arms tighter |
| Ribbons | `ribbons` | four long bands weaving round and above the viewer; points travel along them and the waveform ripples them |
| Rain | `rain` | points falling through a column 4 m across and 3 m tall round the viewer, fading in at the top and out at the floor; a beat makes them hang |
| Ring | `ring` | a hoop 2 m in radius round the viewer at chest height; the waveform runs round it and lifts the points into bars, like a circular equaliser |

A step between two formations does not fade: the points flow to their new places over two
seconds, each setting off at its own moment. A step during a flow waits for it to finish, and
only the latest one waiting is kept. A step between a formation and any other scene fades
through black as above. A point keeps its colour, its spot in the MilkDrop frame, through
every shift.

The swarm also shifts on its own at a big moment in the music: the music coming back in after
a quiet passage, which is what a drop is. Quiet means at least four seconds below 70% of the
song's long-run level, and coming back in means jumping well above the level of the last few
seconds. The swarm then flows to another formation chosen at random, at most once every 20
seconds and not in the page's first 20. It only ever goes from one formation to another, never
into or out of the swarm. Steady music, loud or quiet, never sets it off, nor does music that
gets louder and stays louder, nor silence; a song that starts after four seconds of silence
does. Open the page with `shift=0` to turn it off.

Whatever the formation, every point is carried a few centimetres along slow swirling currents
whose pace follows the mids; each beat in the bass sends a ripple out from the middle of the
formation; and treble above its average makes points flash. Points differ in size: most are
small and a few are large.

A point crossing the view fast is drawn as a streak along its direction of travel: a falling
raindrop, a point near the middle of the vortex, every point during a shift. A slow point stays
a round dot, a streak is at most five times as long as the dot is wide, and it is dimmed by as
much as it is stretched, so streaks add no light. To find a point's travel the shader works
its place out twice, which makes streaks the most expensive thing the swarm does: `streaks=0`
builds the shader without any of it. (`STREAKS_ENABLED` in `scenes/swarmStreaks.ts` does the
same for every page.)

The swarm is placed once, when it comes in from another scene (and again on entering or
leaving the headset): on the floor under the viewer, facing the way they are facing at that
moment. It then stays there in the room, whatever formation it takes.

## The room view

The page starts in full VR. The left trigger fades the real room in behind the current scene
over half a second, and out again; `room=1` starts with it showing. Nothing is shown in the
headset when it changes.

| Scene | With the room showing |
|---|---|
| The swarm, in every formation | points of light with no background of their own, which now know the room is there: see below |
| Floating shards | unchanged: solid panels floating in the room |
| Dome, tunnel, terrain | see-through by brightness: bright parts glow over the room, dark parts show it |

The page asks the headset for a mixed-reality session (`immersive-ar`) and shows full VR
inside it as a black backdrop, because a page cannot move between the two kinds of session
without ending one. Where mixed reality is not offered it falls back to `immersive-vr`: the
toggle still changes state there, and on the desktop page, but there is no room to show, so
the only effect is that the dome, tunnel and terrain are drawn see-through over black.

### The swarm in the room

While the room is showing, the swarm does two things with it. Both fade in and out with the
room, and neither does anything in full VR.

- **Landing.** A point that reaches a real flat surface (the floor, a wall, the ceiling, a
  tabletop) splashes on it: a short flash that spreads a little over the surface, and then
  the point is gone until its formation brings it back. Nothing is drawn beyond a surface, or
  under a table. Rain and the fountain splash all the time; a wide formation leaves a sparkling
  line where it meets a wall. The surfaces are the ones from the room setup done on the
  headset, at most sixteen of them, the largest first. A couch is not a flat surface, so
  points do not splash on it.
- **Hiding.** A point behind a real object is hidden by it, with a soft edge, using the
  headset's live depth picture of the room. This is the swarm's own test: the other scenes are
  drawn exactly as before.

For either to do anything the headset must have its **room setup done** (the space setup in
the headset's own settings; the page never starts it), and the browser's **permission
prompt on entering must be accepted**: the page asks for the room's surfaces and its depth as
optional features of the session, and the prompt is the only new thing a viewer sees. If
either is refused or missing, or there is no room setup, that effect is simply off and the
swarm behaves as it did before. `land=0` and `hide=0` switch each off and stop the page asking
for it; with both, the session is the one the page asked for before any of this.

`fakeroom=1` is for checking without a headset. On the flat page it stands a made-up room in
for the headset's (a floor, four walls, a ceiling and a table, drawn as faint outlines) and a
made-up depth picture (a pillar under a metre away, across part of the view to the right of the
middle, in two layers as the headset's two eyes have). It does nothing in a headset session.

## URL parameters

| Parameter | Default | Meaning |
|---|---|---|
| `res` | `1536` | Butterchurn render size in pixels, 512 to 4096 |
| `tiles` | `4x2` | mirrored copies of the frame, across by down |
| `copy` | off | `copy=1` uploads Butterchurn's canvas each frame instead of sharing a GL context |
| `hud` | off | `hud=1` starts with the info panel showing |
| `scene` | `dome` | the scene to start in: `dome`, `tunnel`, `shards`, `terrain`, or one of the swarm's formations; any other name means `dome` |
| `auto` | on | `auto=0` stops the scene changing when the song changes |
| `shift` | on | `shift=0` stops the swarm changing formation on its own at big moments in the music |
| `streaks` | on | `streaks=0` draws the swarm's fast points as round dots, not streaks, and saves what streaks cost |
| `room` | off | `room=1` starts with the real room showing |
| `land` | on | `land=0` stops the swarm's points splashing on the room's flat surfaces, and the page asking the headset for them |
| `hide` | on | `hide=0` stops real objects hiding the swarm's points, and the page asking the headset for depth |
| `fakeroom` | off | `fakeroom=1` gives the flat page a made-up room and depth picture, to check landing and hiding without a headset |
| `tunnel` | `slow` | how fast the tunnel walls pass: `slow`, `fast` or `still`. Forward motion in VR does not suit everyone |

`tiles` also sets the tiling of the swarm's colours and the terrain's sky.

To compare the two render paths on the headset, open `?hud=1` and `?hud=1&copy=1` and read
the frame rate from the panel.

## Development

```sh
npm test            # unit tests
npm run typecheck
npm run dev         # page with hot reload on :5173, proxied to a running relay
npm run build && npm run check-page -- "scene=tunnel" "scene=terrain&copy=1"
npm run fps-log     # frame rate on the headset, per scene, formation, streaks, room state, landing, hiding and preset
```

`check-page` opens each view in headless Chrome against its own relay and fake source, fails
on a console error, a black picture, or a preset, scene, room or song change that does not
happen, on a step between two formations that goes black or draws the curtain, and on any other
step that does not. It leaves screenshots in `artifacts/`. By default it opens every scene three times:
shared, copy mode, and with `room=1`, and then two formations with `streaks=0`. Its views are
opened with `auto=0` and `shift=0` so that nothing changes the scene under them. Then it opens
three formations in the fake room (`fakeroom=1&room=1`), shared and in copy mode, with landing
and hiding in the swarm's shader, and takes a second screenshot of each looking down at the
table. Two things there are measured, each on a page with the effect and on one without, by
counting lit pixels with the room showing and with it not: hiding must take away most of the
rain behind the fake pillar, and landing most of the galaxy beyond the fake wall, and the
room showing must change nothing on the page without. It ends by
playing a quiet passage and a drop at a formation, which must shift on it, and again under
`shift=0`, which must not. A fake-room picture that is lit but wrong still passes: look at
`artifacts/fake-room-*.png`. On a machine
without a GPU, set `DOME_SOFTWARE_GL=1`; the whole run then takes about half an hour.

`fps-log` watches every dome tab open in the Quest browser and takes each second's sample from
the one that is presenting, so a stale tab left open does not get logged in place of the one
being worn. Its rows say which formation the swarm was in and whether streaks were on, and
what the swarm was doing with the room: `land` and `hide` as the page was asked for them,
`surfaces` (how many flat surfaces the headset gave it; 0 means landing is doing nothing) and
`depth` (`live` when there is a depth picture to hide behind). To see what landing and hiding
cost, log the same formation with both on, with `hide=0`, and with `land=0&hide=0`.
Headless Chrome has no headset, so the mixed-reality session and how anything looks over a
real room are only ever checked on the Quest.

Each scene is one module in `src/web/scenes/` behind the contract in `types.ts`, listed in
`registry.ts`; `src/web/sceneManager.ts` runs the transitions. The swarm is `scenes/swarm.ts`.
Each of its formations is a module in `scenes/formations/` holding a plain TypeScript function
and the shader chunk written from it, side by side; `scenes/swarmShader.ts` puts the chunks
together. The TypeScript is what the unit tests run, so change the two together.
What the page knows of the real room is in `src/web/room/`: `roomSense.ts` hands each frame
the room's surfaces and depth picture, from the headset or the fake room, and what the swarm
does with them is in `scenes/swarmLanding.ts` and `scenes/swarmHiding.ts`, each again a plain
function beside its shader chunk.

The Butterchurn build in `vendor/` comes from a fork; see [vendor/README.md](vendor/README.md).

The relay listens on loopback only. Do not expose it on the LAN: any client can connect as
the source, and preset equations run in the page.
