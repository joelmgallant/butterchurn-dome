/** Long enough to take the frame-to-frame jumps out of a level, short enough to still follow the music. */
export const LEVEL_SMOOTHING_SECONDS = 0.35;

/** How far from average a level has to be for a panel to reach its full tilt: 1 / gain. */
const TILT_GAIN = 1.25;

/**
 * How hard a smoothed level leans the panels, from -1 to 1. Levels sit at 1 for average
 * loudness, so that is the resting pose. The cap is what stops a loud passage from turning a
 * panel past the tilt its layout was checked with.
 */
export function tiltDrive(smoothedLevel: number): number {
  if (Number.isNaN(smoothedLevel)) return 0;
  return Math.min(1, Math.max(-1, (smoothedLevel - 1) * TILT_GAIN));
}
