/** How quickly the pulse follows a rising bass level: fast, so a beat lands on the beat. */
export const PULSE_ATTACK_SECONDS = 0.04;
/** How quickly it lets go again: slower, so points swell and ease back instead of flickering. */
export const PULSE_RELEASE_SECONDS = 0.25;

/** Point size relative to its resting size. Silence cannot shrink the points to nothing... */
export const MIN_PULSE_SCALE = 0.7;
/** ...and a bass spike cannot blow them up into overlapping blobs (or the overdraw that comes with them). */
export const MAX_PULSE_SCALE = 1.4;
/** How much of the bass level's swing around its average reaches the point size. */
const PULSE_GAIN = 0.5;

/**
 * The raw bass level jumps from frame to frame. This follows it with an exponential ease,
 * quicker up than down, written in terms of elapsed time so the pulse looks the same at 90
 * frames a second in the headset as at 10 in a software-rendered check.
 */
export function smoothedBass(previous: number, raw: number, delta: number): number {
  if (!(delta > 0) || !Number.isFinite(raw)) return previous;
  const timeConstant = raw > previous ? PULSE_ATTACK_SECONDS : PULSE_RELEASE_SECONDS;
  return raw + (previous - raw) * Math.exp(-delta / timeConstant);
}

/** The size multiplier for a (smoothed) bass level: 1 at average loudness, clamped at both ends. */
export function pulseScale(bass: number): number {
  if (!Number.isFinite(bass)) return 1;
  return Math.min(MAX_PULSE_SCALE, Math.max(MIN_PULSE_SCALE, 1 + (bass - 1) * PULSE_GAIN));
}
