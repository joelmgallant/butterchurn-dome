import type { SwarmAudio } from "../swarmMotion";
import type { PointSeeds } from "./seeds";
import { RESTING_EXTRAS, glslFloat, thereAndBack, type FormationExtras, type FormationPoint } from "./shared";

/** The hoop: round the viewer, at chest height. */
export const RING_RADIUS_M = 2;
export const RING_HEIGHT_M = 1.2;
/** How far a point at rest sits from the hoop's line, inwards or outwards, up or down. */
export const RING_TUBE_M = 0.04;
/** How high the waveform at full deflection lifts the top of a bar. Music rarely comes near it. */
export const RING_LIFT_M = 1.2;
/** How many times the waveform is laid round the hoop, there and back, so it has no seam. */
const WAVE_REPEATS = 2;
export const RING_POINT_DIAMETER_M = 0.02;

/** Where round the hoop a point reads the waveform: the same place for every point on one bearing. */
export function ringWaveCoordinate(seeds: PointSeeds): number {
  return thereAndBack(seeds.turn * WAVE_REPEATS);
}

/** How high the bar at a point's bearing stands, for the waveform there (-1 to 1): either swing lifts it. */
export function ringLift(wave: number): number {
  return RING_LIFT_M * Math.abs(wave);
}

/** The middle of the hoop, on the viewer's axis. */
export function ringCentre(): [number, number, number] {
  return [0, RING_HEIGHT_M, 0];
}

/**
 * A hoop of points round the viewer that the waveform runs round like a circular equaliser.
 * At rest it is a thin ring. Where the waveform swings, the points on that bearing are lifted
 * into a bar: `rise` says how far up the bar a point goes, so the picture runs up each bar,
 * and `turn` is its bearing. A point only ever moves straight up and down.
 *
 * The reference RING_GLSL is written from: change the two together.
 */
export function ringPosition(
  seeds: PointSeeds,
  _clock: number,
  _audio: SwarmAudio,
  extras: FormationExtras = RESTING_EXTRAS,
): FormationPoint {
  const angle = 2 * Math.PI * seeds.turn;
  const radius = RING_RADIUS_M + (2 * seeds.depth - 1) * RING_TUBE_M;
  const atRest = RING_HEIGHT_M + (2 * seeds.phase - 1) * RING_TUBE_M;
  return {
    x: radius * Math.cos(angle),
    y: atRest + seeds.rise * ringLift(extras.wave(ringWaveCoordinate(seeds))),
    z: radius * Math.sin(angle),
    brightness: 1,
  };
}

export function ringPointDiameter(): number {
  return RING_POINT_DIAMETER_M;
}

export const RING_GLSL = /* glsl */ `
  vec4 ringFormation(PointSeeds seeds, float clock) {
    const float TUBE_M = ${glslFloat(RING_TUBE_M)};
    float angle = FULL_TURN * seeds.turn;
    float radius = ${glslFloat(RING_RADIUS_M)} + (2.0 * seeds.depth - 1.0) * TUBE_M;
    float atRest = ${glslFloat(RING_HEIGHT_M)} + (2.0 * seeds.phase - 1.0) * TUBE_M;
    float lift = ${glslFloat(RING_LIFT_M)} * abs(waveAt(thereAndBack(seeds.turn * ${glslFloat(WAVE_REPEATS)})));
    return vec4(radius * cos(angle), atRest + seeds.rise * lift, radius * sin(angle), 1.0);
  }
`;
