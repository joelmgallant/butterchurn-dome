import type { SwarmAudio } from "../swarmMotion";
import type { PointSeeds } from "./seeds";
import {
  RESTING_EXTRAS,
  TIME_WRAP_SECONDS,
  glslFloat,
  thereAndBack,
  wholeCyclesPerWrap,
  type FormationExtras,
  type FormationPoint,
} from "./shared";

export const RIBBON_COUNT = 4;
/** How wide a band is, edge to edge. Its width stands upright. */
export const RIBBON_WIDTH_M = 0.3;
/** How thick a band is, from its inner face to its outer. */
export const RIBBON_THICKNESS_M = 0.06;
/** The lowest band's distance from the viewer and height at rest, and how much further out and up each next one is. */
const FIRST_RADIUS_M = 1.6;
const RADIUS_STEP_M = 0.4;
const FIRST_HEIGHT_M = 0.8;
const HEIGHT_STEP_M = 0.5;
/** How far a band weaves in and out and up and down as it goes round. */
export const RADIUS_WEAVE_M = 0.35;
export const HEIGHT_WEAVE_M = 0.3;
/** Whole weaves in one trip round the viewer, so each band closes on itself. */
const RADIUS_WEAVES = 2;
const HEIGHT_WEAVES = 3;
/** How far round its weaves each next band starts, in radians, so the bands cross instead of nesting. */
const RADIUS_WEAVE_OFFSET = 1.7;
const HEIGHT_WEAVE_OFFSET = 2.3;
/** How long a point takes to travel once round its band. */
export const RIBBON_LAP_SECONDS = 45;
/** How far the waveform at full deflection lifts or drops a band. */
export const RIBBON_WAVE_REACH_M = 0.25;
export const RIBBONS_POINT_DIAMETER_M = 0.02;
const LAPS_PER_WRAP = wholeCyclesPerWrap(RIBBON_LAP_SECONDS);

/** Which band a point belongs to, 0 to RIBBON_COUNT - 1. */
export function ribbonBand(seeds: PointSeeds): number {
  return Math.min(RIBBON_COUNT - 1, Math.floor(seeds.lane * RIBBON_COUNT));
}

/**
 * How far round its band a point is, as a share of a trip (0..1). It starts at its own `turn`
 * and travels, a whole number of laps in a wrap of the clock; neighbouring bands go opposite ways.
 */
export function ribbonAlong(seeds: PointSeeds, clock: number): number {
  const direction = ribbonBand(seeds) % 2 === 0 ? 1 : -1;
  const along = seeds.turn + (direction * LAPS_PER_WRAP * clock) / TIME_WRAP_SECONDS;
  return along - Math.floor(along);
}

/** The middle line of a band at a share of the way round it: a loop round the viewer that weaves. */
export function ribbonMiddle(band: number, along: number): { x: number; y: number; z: number } {
  const angle = 2 * Math.PI * along;
  const radius = FIRST_RADIUS_M + RADIUS_STEP_M * band + RADIUS_WEAVE_M * Math.sin(RADIUS_WEAVES * angle + RADIUS_WEAVE_OFFSET * band);
  const height = FIRST_HEIGHT_M + HEIGHT_STEP_M * band + HEIGHT_WEAVE_M * Math.sin(HEIGHT_WEAVES * angle + HEIGHT_WEAVE_OFFSET * band);
  return { x: radius * Math.cos(angle), y: height, z: radius * Math.sin(angle) };
}

/** The middle of the space the bands weave through: on the viewer's axis, at about chest height. */
export function ribbonsCentre(): [number, number, number] {
  return [0, FIRST_HEIGHT_M + (HEIGHT_STEP_M * (RIBBON_COUNT - 1)) / 2, 0];
}

/**
 * Four long bands weaving round and above the viewer. A point travels along its band; `rise`
 * places it across the band's width and `turn` along it, so each band shows the picture laid
 * along it. The waveform is read there and back along each band and lifts the band where it
 * swings, so it ripples.
 *
 * The reference RIBBONS_GLSL is written from: change the two together.
 */
export function ribbonsPosition(
  seeds: PointSeeds,
  clock: number,
  _audio: SwarmAudio,
  extras: FormationExtras = RESTING_EXTRAS,
): FormationPoint {
  const along = ribbonAlong(seeds, clock);
  const middle = ribbonMiddle(ribbonBand(seeds), along);
  const outward = Math.hypot(middle.x, middle.z);
  const thickness = ((seeds.depth - 0.5) * RIBBON_THICKNESS_M) / outward;
  return {
    x: middle.x * (1 + thickness),
    y: middle.y + (seeds.rise - 0.5) * RIBBON_WIDTH_M + RIBBON_WAVE_REACH_M * extras.wave(thereAndBack(along)),
    z: middle.z * (1 + thickness),
    brightness: 1,
  };
}

export function ribbonsPointDiameter(): number {
  return RIBBONS_POINT_DIAMETER_M;
}

export const RIBBONS_GLSL = /* glsl */ `
  vec4 ribbonsFormation(PointSeeds seeds, float clock) {
    float band = min(${glslFloat(RIBBON_COUNT - 1)}, floor(seeds.lane * ${glslFloat(RIBBON_COUNT)}));
    float direction = mod(band, 2.0) < 0.5 ? 1.0 : -1.0;
    float along = fract(seeds.turn + direction * fract(${glslFloat(LAPS_PER_WRAP)} * clock / TIME_WRAP_SECONDS));
    float angle = FULL_TURN * along;
    float radius = ${glslFloat(FIRST_RADIUS_M)} + ${glslFloat(RADIUS_STEP_M)} * band
      + ${glslFloat(RADIUS_WEAVE_M)} * sin(${glslFloat(RADIUS_WEAVES)} * angle + ${glslFloat(RADIUS_WEAVE_OFFSET)} * band);
    float height = ${glslFloat(FIRST_HEIGHT_M)} + ${glslFloat(HEIGHT_STEP_M)} * band
      + ${glslFloat(HEIGHT_WEAVE_M)} * sin(${glslFloat(HEIGHT_WEAVES)} * angle + ${glslFloat(HEIGHT_WEAVE_OFFSET)} * band);
    float outward = radius + (seeds.depth - 0.5) * ${glslFloat(RIBBON_THICKNESS_M)};
    float lifted = height + (seeds.rise - 0.5) * ${glslFloat(RIBBON_WIDTH_M)}
      + ${glslFloat(RIBBON_WAVE_REACH_M)} * waveAt(thereAndBack(along));
    return vec4(outward * cos(angle), lifted, outward * sin(angle), 1.0);
  }
`;
