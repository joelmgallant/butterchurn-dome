import type { SwarmAudio } from "../swarmMotion";
import type { PointSeeds } from "./seeds";
import {
  RESTING_EXTRAS,
  TIME_WRAP_SECONDS,
  bassPulse,
  glslFloat,
  type FormationExtras,
  type FormationPoint,
} from "./shared";

/** Nothing orbits nearer the viewer than this: out of the face, and past an outstretched hand. */
export const INNER_RADIUS_M = 0.8;
/** The disc's outer edge: about the far wall of a room. */
export const OUTER_RADIUS_M = 3.5;
/** The disc's depth from its lowest point to its highest, bob included. */
export const THICKNESS_M = 1.5;
/** How far a point rises and falls about its resting height. */
export const BOB_REACH_M = 0.1;
/** How long the innermost points take to go once round. Slow: the viewer is standing inside it. */
export const INNER_TURN_SECONDS = 12;
/** Whole bobs in one wrap of the clock: one every eight seconds. */
export const BOB_CYCLES_PER_WRAP = 450;
/** How much of the bass pulse reaches the radius: the disc breathes, it does not pump. */
const WIDEN_SHARE = 0.25;
export const VORTEX_POINT_DIAMETER_M = 0.03;

/** What a point's seeds give it once. */
export interface VortexOrbit {
  /** Metres from the vertical axis through the viewer, at average bass. */
  radius: number;
  /** Resting height relative to the middle of the disc. */
  height: number;
  /** Where round the axis it starts, as a share of a turn (0..1). */
  startTurn: number;
  /** Whole turns it makes in one wrap of the clock. */
  turnsPerWrap: number;
  /** Where in its bob it starts, 0..1. */
  bobPhase: number;
}

/**
 * Angular speed falls in proportion to radius, so every point moves along its circle at about
 * the same pace and the inner ones go round soonest. Rounded to whole turns per wrap, and at
 * least one, so no point stands still.
 */
export function turnsPerWrapFor(radius: number): number {
  const innerTurns = TIME_WRAP_SECONDS / INNER_TURN_SECONDS;
  return Math.max(1, Math.round((innerTurns * INNER_RADIUS_M) / radius));
}

/** The radius multiplier for the bass: 1 at average loudness, and never far from it. */
export function vortexWiden(audio: SwarmAudio): number {
  return 1 + (bassPulse(audio) - 1) * WIDEN_SHARE;
}

/**
 * A point's orbit, from its seeds. Radii are even between the two limits, not even by area:
 * that puts as many points near the viewer as far, and the near ones are what give the
 * parallax. Resting heights leave room for the bob, so no point leaves the disc. The radius
 * comes from `rise` and the starting bearing from `turn`, the two seeds a point's colour
 * follows, so the picture turns with the points and shears as the inner ones pull ahead.
 */
export function vortexOrbit(seeds: PointSeeds): VortexOrbit {
  const radius = INNER_RADIUS_M + (OUTER_RADIUS_M - INNER_RADIUS_M) * seeds.rise;
  return {
    radius,
    height: (THICKNESS_M / 2 - BOB_REACH_M) * (2 * seeds.depth - 1),
    startTurn: seeds.turn,
    turnsPerWrap: turnsPerWrapFor(radius),
    bobPhase: seeds.phase,
  };
}

/** The middle of the disc: the viewer's head. */
export function vortexCentre(headHeight: number): [number, number, number] {
  return [0, headHeight, 0];
}

/**
 * A slow disc of points turning round the viewer at head height, the inner ones pulling ahead.
 * The reference VORTEX_GLSL is written from: change the two together.
 */
export function vortexPosition(
  seeds: PointSeeds,
  clock: number,
  audio: SwarmAudio,
  extras: FormationExtras = RESTING_EXTRAS,
): FormationPoint {
  const orbit = vortexOrbit(seeds);
  const share = clock / TIME_WRAP_SECONDS;
  const angle = 2 * Math.PI * (orbit.turnsPerWrap * share + orbit.startTurn);
  const bob = BOB_REACH_M * Math.sin(2 * Math.PI * (BOB_CYCLES_PER_WRAP * share + orbit.bobPhase));
  const radius = orbit.radius * vortexWiden(audio);
  return {
    x: radius * Math.cos(angle),
    y: extras.headHeight + orbit.height + bob,
    z: radius * Math.sin(angle),
    brightness: 1,
  };
}

export function vortexPointDiameter(): number {
  return VORTEX_POINT_DIAMETER_M;
}

export const VORTEX_GLSL = /* glsl */ `
  vec4 vortexFormation(PointSeeds seeds, float clock) {
    float restingRadius = mix(${glslFloat(INNER_RADIUS_M)}, ${glslFloat(OUTER_RADIUS_M)}, seeds.rise);
    float restingHeight = ${glslFloat(THICKNESS_M / 2 - BOB_REACH_M)} * (2.0 * seeds.depth - 1.0);
    // floor(x + 0.5) is how the reference rounds.
    float turnsPerWrap = max(1.0, floor(${glslFloat((TIME_WRAP_SECONDS / INNER_TURN_SECONDS) * INNER_RADIUS_M)} / restingRadius + 0.5));
    float share = clock / TIME_WRAP_SECONDS;
    // Only the fraction of a turn matters, and taking it first keeps the angle small and exact.
    float angle = FULL_TURN * fract(turnsPerWrap * share + seeds.turn);
    float bob = ${glslFloat(BOB_REACH_M)} * sin(FULL_TURN * fract(${glslFloat(BOB_CYCLES_PER_WRAP)} * share + seeds.phase));
    float radius = restingRadius * (1.0 + (bassPulse - 1.0) * ${glslFloat(WIDEN_SHARE)});
    return vec4(radius * cos(angle), headHeight + restingHeight + bob, radius * sin(angle), 1.0);
  }
`;
