/**
 * Follows an audio level with an exponential ease. The raw levels jump from frame to frame,
 * and anything driven by them directly would judder. It is written in terms of elapsed time,
 * so a scene moves the same at 90 frames a second in the headset as at 10 in a software check:
 * about 63% of the gap is closed in `smoothingSeconds`, however many frames that takes.
 *
 * A frame with no usable time, or a level that is not a number, leaves the value where it
 * was, so one bad frame cannot poison the rest.
 */
export function smoothLevel(previous: number, level: number, delta: number, smoothingSeconds: number): number {
  if (!(delta > 0) || !Number.isFinite(level)) return previous;
  return level + (previous - level) * Math.exp(-delta / smoothingSeconds);
}
