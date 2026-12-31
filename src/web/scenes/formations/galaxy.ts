import type { SwarmAudio } from "../swarmMotion";
import type { PointSeeds } from "./seeds";
import { TIME_WRAP_SECONDS, bassPulse, glslFloat, wholeCyclesPerWrap, type FormationPoint } from "./shared";

/** From the galaxy's centre to the tips of its arms. */
export const GALAXY_RADIUS_M = 1.2;
/** The centre: ahead of the viewer, a little below a standing eye. */
export const GALAXY_DISTANCE_M = 2.5;
export const GALAXY_HEIGHT_M = 1.4;
/** How far the disc is tipped up from lying flat, its face towards the viewer. */
export const GALAXY_TILT_RADIANS = (60 * Math.PI) / 180;
export const GALAXY_ARMS = 3;
/** How long the galaxy takes to turn once. Slowly: it is a thing to look at, not to follow. */
export const GALAXY_TURN_SECONDS = 40;
/** How far round an arm has wound by the time it reaches the rim, at average bass, in turns. */
export const ARM_WIND_TURNS = 0.75;
/** How much of the bass pulse reaches the winding: bass tightens the arms and quiet loosens them. */
const WIND_SHARE = 0.5;
/** How much of the gap between two arms an arm fills. Less than 1 leaves dark lanes between them. */
const ARM_SPREAD = 0.8;
/** The disc's depth at its centre; it thins to nothing at the rim. */
const BULGE_THICKNESS_M = 0.25;
export const GALAXY_POINT_DIAMETER_M = 0.014;
const TURNS_PER_WRAP = wholeCyclesPerWrap(GALAXY_TURN_SECONDS);

/**
 * Where a point sits in the disc before it turns: how far out, as a share of the radius, and
 * its bearing, as a share of a turn. Radii are even, which crowds the centre into a bright
 * core. The bearing is the point's own `turn`, pulled towards the middle of the nearest arm, so
 * the picture still wraps round the galaxy.
 */
export function galaxyPlace(seeds: PointSeeds): { radiusShare: number; bearing: number } {
  const acrossArms = seeds.turn * GALAXY_ARMS;
  const arm = Math.floor(acrossArms);
  const fromArmMiddle = 2 * (acrossArms - arm) - 1;
  // Squaring keeps the sign and crowds points towards the middle of the arm.
  const pulled = fromArmMiddle * Math.abs(fromArmMiddle) * ARM_SPREAD;
  return { radiusShare: seeds.rise, bearing: (arm + 0.5 + 0.5 * pulled) / GALAXY_ARMS };
}

/** How far round an arm winds from the centre to the rim, in turns, for the bass. */
export function armWinding(audio: SwarmAudio): number {
  return ARM_WIND_TURNS * (1 + (bassPulse(audio) - 1) * WIND_SHARE);
}

export function galaxyCentre(): [number, number, number] {
  return [0, GALAXY_HEIGHT_M, -GALAXY_DISTANCE_M];
}

/**
 * Spiral arms turning slowly ahead of the viewer, the disc tipped to face them. The whole
 * galaxy turns as one, a whole number of times in a wrap of the clock; bass winds the arms
 * tighter, which moves the outer points most and the core not at all.
 *
 * The reference GALAXY_GLSL is written from: change the two together.
 */
export function galaxyPosition(seeds: PointSeeds, clock: number, audio: SwarmAudio): FormationPoint {
  const { radiusShare, bearing } = galaxyPlace(seeds);
  const turned = (TURNS_PER_WRAP * clock) / TIME_WRAP_SECONDS;
  const angle = 2 * Math.PI * (bearing + armWinding(audio) * radiusShare + turned);
  const radius = GALAXY_RADIUS_M * radiusShare;
  // In the disc's own plane, then its depth, which is thickest at the core.
  const across = radius * Math.cos(angle);
  const along = radius * Math.sin(angle);
  const above = (seeds.depth - 0.5) * BULGE_THICKNESS_M * (1 - radiusShare);
  // Tipped about the left-to-right axis, so the face that was up turns towards the viewer.
  const cosine = Math.cos(GALAXY_TILT_RADIANS);
  const sine = Math.sin(GALAXY_TILT_RADIANS);
  return {
    x: across,
    y: GALAXY_HEIGHT_M + above * cosine - along * sine,
    z: -GALAXY_DISTANCE_M + above * sine + along * cosine,
    brightness: 1,
  };
}

export function galaxyPointDiameter(): number {
  return GALAXY_POINT_DIAMETER_M;
}

export const GALAXY_GLSL = /* glsl */ `
  vec4 galaxyFormation(PointSeeds seeds, float clock) {
    const float ARMS = ${glslFloat(GALAXY_ARMS)};
    float acrossArms = seeds.turn * ARMS;
    float arm = floor(acrossArms);
    float fromArmMiddle = 2.0 * (acrossArms - arm) - 1.0;
    float pulled = fromArmMiddle * abs(fromArmMiddle) * ${glslFloat(ARM_SPREAD)};
    float bearing = (arm + 0.5 + 0.5 * pulled) / ARMS;
    float radiusShare = seeds.rise;

    float winding = ${glslFloat(ARM_WIND_TURNS)} * (1.0 + (bassPulse - 1.0) * ${glslFloat(WIND_SHARE)});
    float turned = fract(${glslFloat(TURNS_PER_WRAP)} * clock / TIME_WRAP_SECONDS);
    // Only the fraction of a turn matters, and taking it first keeps the angle small and exact.
    float angle = FULL_TURN * fract(bearing + winding * radiusShare + turned);
    float radius = ${glslFloat(GALAXY_RADIUS_M)} * radiusShare;
    float across = radius * cos(angle);
    float along = radius * sin(angle);
    float above = (seeds.depth - 0.5) * ${glslFloat(BULGE_THICKNESS_M)} * (1.0 - radiusShare);
    const float COSINE = ${glslFloat(Math.cos(GALAXY_TILT_RADIANS))};
    const float SINE = ${glslFloat(Math.sin(GALAXY_TILT_RADIANS))};
    return vec4(
      across,
      ${glslFloat(GALAXY_HEIGHT_M)} + above * COSINE - along * SINE,
      ${glslFloat(-GALAXY_DISTANCE_M)} + above * SINE + along * COSINE,
      1.0
    );
  }
`;
