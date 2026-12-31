# Butterchurn Dome phase 5: the room-aware swarm

Date: 2026-12-31
Builds on: `2026-12-29-phase-4-swarm-design.md` (phase 4, signed off on the headset 2026-12-31)

## Goal

The swarm already floats in the real room when the room is showing, but it does not know
the room is there: points pass through the floor, the walls and the furniture. Phase 5
makes the swarm aware of the room in two ways. Points splash where they reach a real flat
surface, and points behind a real object are hidden by it.

## Decisions

| Question | Decision |
|---|---|
| What the particles do with the room | Land on surfaces, and hide behind furniture (Joel, 2026-12-31) |
| What happens on landing | Splash and vanish: a short flash that spreads over the surface, then the point is gone until its formation brings it back |
| Which formations land | All eight, by one rule |
| When it applies | Only while the room is showing; both effects fade with the room toggle |
| Unasked UI | None, as before. The browser's own permission prompt on entering is the only new thing a viewer sees. The page never starts the headset's room setup |
| Other scenes | Dome, tunnel, shards and terrain are unchanged |
| Repos touched | The dome repo only. Plugin, relay, wire format and vendored Butterchurn unchanged |

## What the headset gives the page

Both are optional features of the mixed reality session the page already asks for. Neither
has been tried on Joel's headset yet; that is the last stage.

- **Flat surfaces** (`plane-detection`): the floor, walls, ceiling and tabletops from the
  room setup done on the headset, as polygons with a pose. They can take a few seconds to
  arrive after the session starts, and they can change.
- **Live depth** (`depth-sensing`, GPU form): a depth picture of the real room per eye, per
  frame. It exists only while passthrough is on.

If either is refused, missing, or empty (no room setup done), that effect is simply off
and the swarm behaves exactly as in phase 4. With `land=0&hide=0` the page asks for the
same session as phase 4, feature for feature, so there is always a clean baseline.

## Landing

### Approaches considered

| Approach | Verdict |
|---|---|
| Flat surfaces handed to the swarm shader as rectangles | Chosen. Each point checks at most 16 rectangles in the vertex shader; no per-point memory |
| Live depth as the collider | Rejected: only knows what is in view, and is noisy |
| The room mesh | Rejected: far too heavy for 30,000 points in a shader |

So a couch hides points (depth) but points do not splash on it. Floor, walls, ceiling and
tables do both.

### Surfaces

Each detected plane becomes a `Surface`: a rectangle in world space with a centre, a unit
normal, and two unit axes with half-extents (the bounding rectangle of the plane's polygon
in the plane's own space). The normal is turned to face the side the viewer's head is on
when the surface is first read or changes: the viewer is always on the room side of the
floor, walls and ceiling, and above a table.

At most `MAX_SURFACES = 16` are used, largest area first. Planes are read again only when
the set or a plane's `lastChangedTime` changes.

### The rule

Worked out per point in the vertex shader, in world space, after drift and ripple, with a
TypeScript twin:

- A point is **beyond** a surface when it is behind the surface's plane and its foot on the
  plane falls inside the rectangle. Under a tabletop counts as beyond the table.
- A point beyond any surface is not drawn.
- Except in a thin band just behind the surface (`SPLASH_DEPTH_M`, first guess 0.15 m):
  there the point is drawn on the surface itself, pushed along it in the point's own seeded
  direction by up to `SPLASH_SPREAD_M` (first guess 0.12 m), larger and brighter at the
  moment of crossing and fading to nothing at the far edge of the band. That is the splash.
- When a point is beyond several surfaces, the one it is least far behind is used.
- A splashing point is not drawn as a streak.

Nothing is remembered per point. A point that crosses a surface quickly flashes briefly; a
shape that cuts through a wall slowly leaves a sparkling line where it meets the wall.
Rain and the fountain cross the floor and tables constantly, so they splash constantly.

How much the rule applies is one number, `landAmount`: the room amount when landing is on
and there are surfaces, otherwise 0. At 0 the swarm is exactly phase 4's; in between,
hidden points are dimmed by it and splashes are scaled by it.

## Hiding

three.js r187 already reads the depth picture when the session has `depth-sensing` in its
GPU form, and offers it as `renderer.xr.getDepthTexture()`. It also draws a full-screen
mesh of its own that writes that depth into the depth buffer for every scene, whenever the
depth picture exists. That mesh would change scenes this phase must not touch (the shards
test depth), so it is kept invisible, always.

The swarm does its own test instead, in its fragment shader: it looks up the real depth at
the pixel the same way three.js's mesh does (`WebXRDepthSensing.js`: a texture array, one
layer per eye, picked by which half of the frame the pixel is in), turns both that and the
point's own depth into metres, and fades the pixel out as the point goes from level with
the real surface to `HIDE_SOFT_EDGE_M` (first guess 0.05 m) behind it. The metres
conversion has a TypeScript twin.

How much it applies is `hideAmount`: the room amount when hiding is on and a depth picture
exists, otherwise 0.

three.js also takes the camera's near and far distances from the depth data when it has
some. Whether that changes anything visible in any scene is checked on the headset.

## Options

Two more address options, both on by default:

- `land=0`: no landing, and `plane-detection` is not asked for.
- `hide=0`: no hiding, and `depth-sensing` is not asked for.

And one for checking without a headset:

- `fakeroom=1`: on the flat page, stands in for the headset with a made-up room (floor,
  four walls, a ceiling and a table) and a made-up depth picture (a pillar across part of
  the view). It does nothing in a headset session.

## Structure

New code lives in `src/web/room/` (what the room is) and beside the swarm (what the swarm
does with it):

- `room/surfaces.ts`: the `Surface` type and the pure maths from a plane's pose and polygon
  to a rectangle, the facing rule, and the choice of the largest sixteen.
- `room/planeReader.ts`: reads the session's planes into surfaces, only when they change.
- `room/depthReader.ts`: the depth picture and its near and far, and keeping three.js's own
  depth mesh invisible.
- `room/fakeRoom.ts`: the made-up room and depth picture.
- `room/roomSense.ts`: the one thing `main.ts` talks to. Each frame it returns the surfaces
  and the depth view, from the headset or the fake room.
- `scenes/swarmLanding.ts`: the landing rule, GLSL and twin.
- `scenes/swarmHiding.ts`: the depth test, GLSL and twin.

`FrameInfo` gains `surfaces` and `depth`; scenes still read nothing else. `SceneSettings`
gains `land` and `hide`. `session.ts` builds its options from the config.

## Testing

- Every rule has a pure TypeScript twin with unit tests: surfaces from planes, the facing
  rule, beyond, the splash, the metres conversion and the fade.
- The plane reader is tested with made-up frames.
- The page check gains views with `fakeroom=1`: the shader compiles and draws with landing
  and hiding on; fewer pixels are lit inside the pillar with hiding on than with `hide=0`.
- The frame-rate logger records landing, hiding, the number of surfaces and whether depth
  is live, so the headset pass gives on-against-off numbers.

## Risks

- **Depth hiding may cost frames.** It is a texture lookup on every pixel of every point.
  If the headset cannot hold frame rate, landing ships and hiding defaults to off.
- **The depth lookup is unproven on the headset.** The fake room proves the shader path,
  not that the headset's depth lines up. Its near and far, its eye layers and its
  resolution are all read from three.js's own handling, and checked in the last stage.
- **Plane normals and labels are whatever the headset says.** The facing rule does not
  trust them, which is why it uses the head.
- **No room setup, no planes.** Landing is then quietly off. The page does not offer to
  start room setup.
- **Constants are first guesses.** Band depth, spread, flash and soft edge are named
  constants to be settled on the headset.

## Build order

1. Surfaces: the type, the maths, the fake room.
2. Landing: the rule and its twin, in the swarm shader, driven by the fake room.
3. Live planes: the session feature and the plane reader.
4. Hiding: the depth reader, the test and its twin, the fake depth picture.
5. Logger, page check and README.
6. Headset pass with Joel, including frame rates with each effect on and off.

## Out of scope

Splashing on furniture that is not a flat surface, settling or bouncing, a formation that
traces the room, formations that choose a real spot to sit, the other four scenes, hand
tracking, starting room setup from the page, and anything in earlier specs' out-of-scope
lists.
