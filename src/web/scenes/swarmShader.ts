import { FORMATIONS } from "./formations/index";
import { FORMATION_SHARED_GLSL } from "./formations/shared";
import { POINT_SIZE_GLSL, SOFT_DISC_GLSL } from "./pointSprite";
import { HIDING_GLSL, HIDING_VERTEX_GLSL } from "./swarmHiding";
import { LANDING_GLSL } from "./swarmLanding";
import { SWARM_LOOK_GLSL } from "./swarmLook";
import { SWARM_MOTION_GLSL } from "./swarmMotion";
import { SHIFT_GLSL } from "./swarmShift";
import { STREAK_FRAGMENT_GLSL, STREAK_VERTEX_GLSL } from "./swarmStreaks";
import { FORMATION_NAMES } from "./types";

/**
 * The swarm's one shader, put together from chunks that live beside the TypeScript they are
 * written from: each formation's in its own module, the shift's in swarmShift.ts, the drift
 * and ripple in swarmMotion.ts, sizes and twinkle in swarmLook.ts, streaks in swarmStreaks.ts.
 * Nothing is uploaded per frame but uniforms, and the processor does no per-point work.
 *
 * There are two of it. With streaks, each point's place is worked out a second time, a moment
 * earlier, to find which way and how fast it is crossing the view. Without, none of that is in
 * the shader at all, so switching streaks off gives back everything they cost. The room's
 * effects are left out the same way: without them the shader is phase 4's, to the letter.
 */

/** Which of the room's effects are in the shader: see swarmLanding.ts and swarmHiding.ts. Both default to off. */
export type RoomEffects = Partial<{ land: boolean; hide: boolean }>;

/** One line per formation: the number in `fromFormation` and `toFormation` picks the function. */
function formationDispatch(): string {
  const branches = FORMATION_NAMES.map(
    (name, index) => `if (formation == ${index}) return ${name}Formation(seeds, clock);`,
  );
  return /* glsl */ `
  vec4 formationPoint(int formation, PointSeeds seeds, float clock) {
    ${branches.join("\n    ")}
    return vec4(0.0);
  }`;
}

// A point is its square stretched along its travel, dimmed by how much bigger that made it.
// The earlier place is given the same drift and ripple as the place now, so neither is worked
// out twice and neither counts as travel: both are small and slow.
// Only the place now is landed. A point the room has touched is drawn where the surface is and
// its earlier place is not, so it has no travel worth the name: it is left a round dot.
const streakMain = (land: boolean) => /* glsl */ `
    heldSeconds = earlierRainHeld;
    vec4 earlier = swarmPoint(seeds, clock - STREAK_SECONDS, earlierShiftProgress);
    vec4 earlierClip = projectionMatrix * modelViewMatrix * vec4(place - (placed.xyz - earlier.xyz), 1.0);
    vec2 travel = appearedSince(placed.w, earlier.w) ? vec2(0.0) : travelPixels(gl_Position, earlierClip, viewportHeight);${
      land ? "\n    if (landingTouched(landing)) travel = vec2(0.0);" : ""
    }
    vStreak = pointStreak(travel, diameterPixels);
    vBrightness *= streakDimming(vStreak.z);
    gl_PointSize = diameterPixels * vStreak.z;`;

// The landing test is done in world space, where the surfaces are: swarm space is fixed
// wherever the swarm was placed. Written after the colour and brightness it changes.
const LANDED_PLACE_GLSL = /* glsl */ `
    Landing landing = landPoint((modelMatrix * vec4(place, 1.0)).xyz, lookSeeds.y);
    vBrightness *= landing.shown;
    vColour *= splashGain(landing.flash);
    vec4 viewPosition = viewMatrix * vec4(landing.place, 1.0);`;

export function swarmVertexShader(streaks: boolean, { land = false, hide = false }: RoomEffects = {}): string {
  return /* glsl */ `
  uniform sampler2D map;
  uniform float clock;
  uniform int fromFormation;
  uniform int toFormation;
  uniform float shiftProgress;
  uniform float pointDiameter;
  uniform float viewportHeight;
  // three.js counts the points by the attribute named position; here it holds three of the
  // point's seeds (rise, turn, depth). motionSeeds holds phase, lane and stagger; lookSeeds
  // holds size and twinkle.
  attribute vec3 motionSeeds;
  attribute vec2 lookSeeds;
  attribute vec2 frameCoordinate;
  varying vec3 vColour;
  varying float vBrightness;
  // How far the rain's clock is held back: advanceRainHold(), stepped on the processor.
  uniform float rainHeld;
  ${streaks ? "uniform float earlierShiftProgress;\n  uniform float earlierRainHeld;\n  flat varying vec3 vStreak;" : ""}
  ${POINT_SIZE_GLSL}
  ${FORMATION_SHARED_GLSL}
  ${FORMATION_NAMES.map((name) => FORMATIONS[name].glsl).join("\n")}
  ${SHIFT_GLSL}
  ${SWARM_MOTION_GLSL}
  ${SWARM_LOOK_GLSL}
  ${streaks ? STREAK_VERTEX_GLSL : ""}${land ? LANDING_GLSL : ""}${hide ? HIDING_VERTEX_GLSL : ""}
  ${formationDispatch()}

  // Where the point is in swarm space (xyz) and how much of it shows (w), at a time and with
  // the shift so far along. Outside a shift only one formation is worked out; during one,
  // both, blended by how far this point has got.
  vec4 swarmPoint(PointSeeds seeds, float clock, float progress) {
    vec4 arriving = formationPoint(toFormation, seeds, clock);
    if (progress >= 1.0) return arriving;
    vec4 leaving = formationPoint(fromFormation, seeds, clock);
    return mix(leaving, arriving, pointShiftShare(progress, seeds.stagger));
  }

  // The point's place in its formation, then what the swarm adds whatever the formation: the
  // drift's currents and any ripple passing. Both are read at the formation's place, so
  // neither feeds the other.
  vec3 movedPlace(vec3 place) {
    return place + driftOffset(place) + ripplePush(place);
  }

  void main() {
    // The frame has no mipmaps and a vertex shader has no derivatives to choose a level from,
    // so the level is named. The coordinate was mirrored into 0..1 when the seeds were made.
    vColour = textureLod(map, frameCoordinate, 0.0).rgb * twinkle(lookSeeds.y, clock);

    PointSeeds seeds = PointSeeds(position.x, position.y, position.z, motionSeeds.x, motionSeeds.y, motionSeeds.z);
    heldSeconds = rainHeld;
    vec4 placed = swarmPoint(seeds, clock, shiftProgress);
    vBrightness = placed.w;

    vec3 place = movedPlace(placed.xyz);${land ? LANDED_PLACE_GLSL : "\n    vec4 viewPosition = modelViewMatrix * vec4(place, 1.0);"}
    gl_Position = projectionMatrix * viewPosition;${hide ? `\n    vMetresAhead = -viewPosition.z${land ? " - hidingSlack(landing)" : ""};` : ""}
    float diameterPixels = pointSizePixels(viewPosition, pointDiameter * pointScale(lookSeeds.x)${land ? " * splashGrowth(landing.flash)" : ""}, viewportHeight);
    gl_PointSize = diameterPixels;${streaks ? streakMain(land) : ""}
  }
`;
}

// Butterchurn's output is already display-encoded, so the colour goes straight out; the alpha
// only weights how much of it is added, so a point a formation has dimmed thins to nothing.
export function swarmFragmentShader(streaks: boolean, { hide = false }: RoomEffects = {}): string {
  return /* glsl */ `
  varying vec3 vColour;
  varying float vBrightness;
  ${streaks ? `flat varying vec3 vStreak;\n  ${STREAK_FRAGMENT_GLSL}` : SOFT_DISC_GLSL}${hide ? HIDING_GLSL : ""}
  void main() {
    gl_FragColor = vec4(vColour, ${streaks ? "streakedDisc(gl_PointCoord, vStreak)" : "softDisc(gl_PointCoord)"} * vBrightness${hide ? " * shownInRoom()" : ""});
  }
`;
}
