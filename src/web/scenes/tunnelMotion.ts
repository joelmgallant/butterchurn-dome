import type { TunnelSpeed } from "./types";

/** Apparent travel at average loudness (bass 1.0). Slow is a walking pace. */
export const SLOW_METRES_PER_SECOND = 1;
export const FAST_METRES_PER_SECOND = 3;

/** In silence the walls keep drifting at this share of the base speed, so they never stop dead. */
export const QUIET_SPEED_FACTOR = 0.5;
/** Comfort: however loud the bass, the speed never passes this multiple of the base speed. */
export const MAX_SPEED_FACTOR = 1.75;

/** How quickly the smoothed bass follows the raw level: most of the way there in this long. */
export const BASS_SMOOTHING_SECONDS = 0.35;

const BASE_METRES_PER_SECOND: Record<TunnelSpeed, number> = {
  still: 0,
  slow: SLOW_METRES_PER_SECOND,
  fast: FAST_METRES_PER_SECOND,
};

/**
 * How fast the tunnel walls pass, in metres per second, from the viewer's setting and the bass
 * level (about 1.0 at average loudness). Never negative and never above the cap.
 */
export function tunnelSpeed(setting: TunnelSpeed, bass: number): number {
  // Also turns NaN and negative levels into silence.
  const level = bass > 0 ? bass : 0;
  const factor = Math.min(MAX_SPEED_FACTOR, QUIET_SPEED_FACTOR + (1 - QUIET_SPEED_FACTOR) * level);
  return BASE_METRES_PER_SECOND[setting] * factor;
}

/**
 * Exponential smoothing that does not depend on the frame rate: the raw levels jump from frame
 * to frame, and a speed that jumped with them would judder.
 */
export function smoothedLevel(
  previous: number,
  level: number,
  delta: number,
  smoothingSeconds: number = BASS_SMOOTHING_SECONDS,
): number {
  if (!(delta > 0) || !Number.isFinite(level)) return previous;
  return level + (previous - level) * Math.exp(-delta / smoothingSeconds);
}

/**
 * The scroll offset after one more frame, wrapped into 0..period. The pattern repeats every
 * period, so wrapping changes nothing on screen and keeps the offset precise however long the
 * page stays open.
 */
export function advanceScroll(offset: number, speed: number, delta: number, period: number): number {
  const travelled = speed * delta;
  if (!Number.isFinite(travelled) || travelled === 0) return offset;
  const wrapped = (offset + travelled) % period;
  return wrapped < 0 ? wrapped + period : wrapped;
}
