import type { SwarmAudio } from "../swarmMotion";
import type { PointSeeds } from "./seeds";
import {
  RESTING_EXTRAS,
  TIME_WRAP_SECONDS,
  glslFloat,
  wholeCyclesPerWrap,
  type FormationExtras,
  type FormationPoint,
} from "./shared";

/** The column the rain falls through: 4 m across and 3 m tall, round the viewer, from the floor up. */
export const RAIN_RADIUS_M = 2;
export const RAIN_HEIGHT_M = 3;
/** Nothing falls nearer the viewer than this: out of their face. */
export const RAIN_INNER_RADIUS_M = 0.4;
/** The quickest and slowest a point takes to fall the height of the column. */
export const RAIN_MIN_FALL_SECONDS = 3;
export const RAIN_MAX_FALL_SECONDS = 6;
/** The share of its fall, at each end, over which a point fades: its jump back to the top is never seen. */
export const RAIN_FADE_SHARE = 0.12;
/** How long the rain hangs after a beat. */
export const RAIN_HANG_SECONDS = 0.15;
/** How fast the rain makes up the time it hung, as a share of its own speed on top of it. */
export const RAIN_CATCH_UP = 1;
/** The most the rain's clock is ever held back, however the beats fall. */
export const RAIN_MAX_HELD_SECONDS = 0.6;
export const RAIN_POINT_DIAMETER_M = 0.025;

/** How many times a point falls in one wrap of the clock: a whole number, by its `lane`. */
export function fallsPerWrap(seeds: PointSeeds): number {
  return wholeCyclesPerWrap(RAIN_MIN_FALL_SECONDS + (RAIN_MAX_FALL_SECONDS - RAIN_MIN_FALL_SECONDS) * seeds.lane);
}

/** How far through its fall a point is: 0 at the top of the column, up to 1 at the floor. */
export function rainFall(seeds: PointSeeds, clock: number, heldSeconds: number): number {
  const falls = (fallsPerWrap(seeds) * (clock - heldSeconds)) / TIME_WRAP_SECONDS + seeds.phase;
  return falls - Math.floor(falls);
}

function smoothstep(from: number, to: number, value: number): number {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

/** How much of a point shows: nothing at the top, all of it for most of the fall, nothing at the floor. */
export function rainBrightness(fall: number): number {
  return smoothstep(0, RAIN_FADE_SHARE, fall) * (1 - smoothstep(1 - RAIN_FADE_SHARE, 1, fall));
}

/**
 * How far the rain's clock is held back, a frame on. For a moment after each beat the hold
 * grows as fast as time passes, so the rain hangs in the air; then it shrinks again and the
 * rain falls faster until it has caught up. The hold only ever changes as fast as time itself,
 * so the rain never jumps, and never runs backwards.
 */
export function advanceRainHold(heldSeconds: number, secondsSinceBeat: number, delta: number): number {
  if (!(delta > 0)) return heldSeconds;
  if (secondsSinceBeat < RAIN_HANG_SECONDS) return Math.min(RAIN_MAX_HELD_SECONDS, heldSeconds + delta);
  return Math.max(0, heldSeconds - delta * RAIN_CATCH_UP);
}

/** The middle of the column, on the viewer's axis. */
export function rainCentre(): [number, number, number] {
  return [0, RAIN_HEIGHT_M / 2, 0];
}

/**
 * Points falling through a column round the viewer, each down its own line, fading in at the
 * top and out at the floor. Columns are even over the floor (the square root makes the radius
 * even by area), with `rise` giving the radius and `turn` the bearing, so the picture is laid
 * out over the floor plan.
 *
 * The reference RAIN_GLSL is written from: change the two together.
 */
export function rainPosition(
  seeds: PointSeeds,
  clock: number,
  _audio: SwarmAudio,
  extras: FormationExtras = RESTING_EXTRAS,
): FormationPoint {
  const inner = RAIN_INNER_RADIUS_M * RAIN_INNER_RADIUS_M;
  const outer = RAIN_RADIUS_M * RAIN_RADIUS_M;
  const radius = Math.sqrt(inner + (outer - inner) * seeds.rise);
  const angle = 2 * Math.PI * seeds.turn;
  const fall = rainFall(seeds, clock, extras.heldSeconds);
  return {
    x: radius * Math.cos(angle),
    y: RAIN_HEIGHT_M * (1 - fall),
    z: radius * Math.sin(angle),
    brightness: rainBrightness(fall),
  };
}

export function rainPointDiameter(): number {
  return RAIN_POINT_DIAMETER_M;
}

// rainHeld is how far the rain's clock is held back: advanceRainHold(), stepped on the processor.
export const RAIN_GLSL = /* glsl */ `
  uniform float rainHeld;

  vec4 rainFormation(PointSeeds seeds, float clock) {
    const float FADE_SHARE = ${glslFloat(RAIN_FADE_SHARE)};
    float radius = sqrt(mix(${glslFloat(RAIN_INNER_RADIUS_M * RAIN_INNER_RADIUS_M)}, ${glslFloat(RAIN_RADIUS_M * RAIN_RADIUS_M)}, seeds.rise));
    float angle = FULL_TURN * seeds.turn;
    float fallSeconds = mix(${glslFloat(RAIN_MIN_FALL_SECONDS)}, ${glslFloat(RAIN_MAX_FALL_SECONDS)}, seeds.lane);
    // floor(x + 0.5) is how the reference rounds.
    float fallsPerWrap = max(1.0, floor(TIME_WRAP_SECONDS / fallSeconds + 0.5));
    float fall = fract(fallsPerWrap * (clock - rainHeld) / TIME_WRAP_SECONDS + seeds.phase);
    float brightness = smoothstep(0.0, FADE_SHARE, fall) * (1.0 - smoothstep(1.0 - FADE_SHARE, 1.0, fall));
    return vec4(radius * cos(angle), ${glslFloat(RAIN_HEIGHT_M)} * (1.0 - fall), radius * sin(angle), brightness);
  }
`;
