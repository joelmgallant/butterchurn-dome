import { pulseScale } from "./particlePulse";

/**
 * The fountain's motion as plain functions: the reference the vertex shader in fountain.ts is
 * written from, so the arcs are tested without a GPU. Change the two together.
 */

/** Well under real gravity, so an arc is slow enough to follow by eye. */
export const GRAVITY_M_S2 = 4;
/** The share of its loop, at the end, over which a point fades out: its jump back to the base is never seen. */
export const FADE_SHARE = 0.1;
/**
 * The clock handed to the shader starts again this often. A shader's numbers are 32-bit, and
 * seconds counted up through an evening lose the precision that keeps a fast point steady.
 * Every loop length fits this a whole number of times, so the restart moves nothing.
 */
export const TIME_WRAP_SECONDS = 600;

/** How long a point launched upwards at this speed takes to come back to the height it left. */
export function loopSecondsFor(verticalSpeed: number): number {
  return (2 * verticalSpeed) / GRAVITY_M_S2;
}

/** The upward launch speed whose flight lasts exactly this long. */
export function verticalSpeedFor(loopSeconds: number): number {
  return (GRAVITY_M_S2 * loopSeconds) / 2;
}

/** The nearest loop length that fits the time wrap a whole number of times. */
export function wrappableLoopSeconds(loopSeconds: number): number {
  return TIME_WRAP_SECONDS / Math.max(1, Math.round(TIME_WRAP_SECONDS / loopSeconds));
}

/** The clock as the shader gets it: page time, started again every wrap. */
export function wrappedSeconds(seconds: number): number {
  return ((seconds % TIME_WRAP_SECONDS) + TIME_WRAP_SECONDS) % TIME_WRAP_SECONDS;
}

/** Seconds since the point was last launched. `phase` (0..1) staggers the points through the loop. */
export function fountainAge(seconds: number, loopSeconds: number, phase: number): number {
  const loops = seconds / loopSeconds + phase;
  return (loops - Math.floor(loops)) * loopSeconds;
}

/** How much of the point shows: all of it, then down to nothing over the last part of the loop. */
export function fountainFade(age: number, loopSeconds: number): number {
  return Math.min(1, Math.max(0, (loopSeconds - age) / (FADE_SHARE * loopSeconds)));
}

/**
 * Where a point is, relative to the fountain's base on the floor, and how much of it shows.
 * A ballistic arc: velocity times age, less the fall. Bass scales the whole arc about the
 * base, which is the same as scaling the launch speed and gravity together: the point flies
 * higher and wider and still lands as its loop ends, so a change in bass never makes it snap.
 * The scale is the particle cloud's pulse, clamped, so the fountain stays under a ceiling.
 */
export function fountainPoint(
  velocity: readonly [number, number, number],
  loopSeconds: number,
  phase: number,
  seconds: number,
  smoothedBass: number,
): { offset: [number, number, number]; fade: number } {
  const age = fountainAge(seconds, loopSeconds, phase);
  const scale = pulseScale(smoothedBass);
  // Rounding at the very end of the loop must not put a point under the floor.
  const height = Math.max(0, velocity[1] * age - 0.5 * GRAVITY_M_S2 * age * age);
  return {
    offset: [velocity[0] * age * scale, height * scale, velocity[2] * age * scale],
    fade: fountainFade(age, loopSeconds),
  };
}
