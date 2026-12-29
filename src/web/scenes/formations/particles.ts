import { pulseScale } from "../particlePulse";
import type { SwarmAudio } from "../swarmMotion";
import { unitDirection, type PointSeeds } from "./seeds";
import { RESTING_EXTRAS, glslFloat, type FormationExtras, type FormationPoint } from "./shared";

/** Nothing sits nearer the viewer than this when the swarm is placed. */
export const PARTICLES_INNER_RADIUS_M = 1.5;
/** Far enough for depth, near enough that the furthest points are still more than a pixel or two. */
export const PARTICLES_OUTER_RADIUS_M = 6;
/**
 * A point's width at average loudness. Small on purpose: the points blend additively, so every
 * pixel of every point is paid for.
 */
export const PARTICLES_POINT_DIAMETER_M = 0.045;

/**
 * The cloud: a shell round the viewer's head. Directions are even over the sphere, so no part
 * of the view is thinner than another. Distances are even between the two radii, not even by
 * volume: that puts as many points near as far, and the near ones are what give the parallax.
 * It has no motion of its own; the swarm's shared drift carries it.
 *
 * The reference PARTICLES_GLSL is written from: change the two together.
 */
export function particlesPosition(
  seeds: PointSeeds,
  _clock: number,
  _audio: SwarmAudio,
  extras: FormationExtras = RESTING_EXTRAS,
): FormationPoint {
  const direction = unitDirection(seeds);
  const distance = PARTICLES_INNER_RADIUS_M + (PARTICLES_OUTER_RADIUS_M - PARTICLES_INNER_RADIUS_M) * seeds.depth;
  return {
    x: direction.x * distance,
    y: extras.headHeight + direction.y * distance,
    z: direction.z * distance,
    brightness: 1,
  };
}

/** The cloud's reach is its point size: the points swell on bass, as they always have. */
export function particlesPointDiameter(audio: SwarmAudio): number {
  return PARTICLES_POINT_DIAMETER_M * pulseScale(audio.bass);
}

/** The middle of the cloud: the viewer's head. */
export function particlesCentre(headHeight: number): [number, number, number] {
  return [0, headHeight, 0];
}

export const PARTICLES_GLSL = /* glsl */ `
  vec4 particlesFormation(PointSeeds seeds, float clock) {
    float distanceOut = mix(${glslFloat(PARTICLES_INNER_RADIUS_M)}, ${glslFloat(PARTICLES_OUTER_RADIUS_M)}, seeds.depth);
    return vec4(vec3(0.0, headHeight, 0.0) + unitDirection(seeds) * distanceOut, 1.0);
  }
`;
