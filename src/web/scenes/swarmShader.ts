import { FORMATIONS } from "./formations/index";
import { FORMATION_SHARED_GLSL } from "./formations/shared";
import { POINT_SIZE_GLSL, SOFT_DISC_GLSL } from "./pointSprite";
import { SWARM_LOOK_GLSL } from "./swarmLook";
import { SWARM_MOTION_GLSL } from "./swarmMotion";
import { SHIFT_GLSL } from "./swarmShift";
import { FORMATION_NAMES } from "./types";

/**
 * The swarm's one shader, put together from chunks that live beside the TypeScript they are
 * written from: each formation's in its own module, the shift's in swarmShift.ts, the drift
 * and ripple in swarmMotion.ts, sizes and twinkle in swarmLook.ts. Nothing is
 * uploaded per frame but uniforms, and the processor does no per-point work.
 */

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

export function swarmVertexShader(): string {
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
  ${POINT_SIZE_GLSL}
  ${FORMATION_SHARED_GLSL}
  ${FORMATION_NAMES.map((name) => FORMATIONS[name].glsl).join("\n")}
  ${SHIFT_GLSL}
  ${SWARM_MOTION_GLSL}
  ${SWARM_LOOK_GLSL}
  ${formationDispatch()}

  // Where the point is in swarm space (xyz) and how much of it shows (w). Outside a shift only
  // one formation is worked out; during one, both, blended by how far this point has got.
  vec4 swarmPoint(PointSeeds seeds, float clock) {
    vec4 arriving = formationPoint(toFormation, seeds, clock);
    if (shiftProgress >= 1.0) return arriving;
    vec4 leaving = formationPoint(fromFormation, seeds, clock);
    return mix(leaving, arriving, pointShiftShare(shiftProgress, seeds.stagger));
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
    vec4 placed = swarmPoint(seeds, clock);
    vBrightness = placed.w;

    vec4 viewPosition = modelViewMatrix * vec4(movedPlace(placed.xyz), 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = pointSizePixels(viewPosition, pointDiameter * pointScale(lookSeeds.x), viewportHeight);
  }
`;
}

// Butterchurn's output is already display-encoded, so the colour goes straight out; the alpha
// only weights how much of it is added, so a point a formation has dimmed thins to nothing.
export const SWARM_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColour;
  varying float vBrightness;
  ${SOFT_DISC_GLSL}
  void main() {
    gl_FragColor = vec4(vColour, softDisc(gl_PointCoord) * vBrightness);
  }
`;
