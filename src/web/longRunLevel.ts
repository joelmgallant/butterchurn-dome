import type { AudioLevels } from "./scenes/types";

/**
 * Butterchurn reports each band divided by its own running average, and that average follows
 * the band within a few seconds: 0.992 of it is kept each frame at 30 frames a second, a time
 * constant of about 4 s (AudioLevels in vendor/butterchurn.js). So a passage at a quarter of
 * the song's loudness reads as a quarter only for a moment, and as nearly 1 again ten seconds
 * in. That suits a preset, which wants the beat whatever the volume. It hides the shape of a
 * song, which is what a big moment is judged by.
 *
 * This works the levels back out against a much slower average. How far Butterchurn's average
 * has moved can be told from its levels alone: while a level reads above 1 its average is
 * rising, and by how much is fixed by that time constant.
 */

/** The time constant of Butterchurn's own average. */
export const BUTTERCHURN_AVERAGE_SECONDS = 1 / (30 * -Math.log(0.992));
/** The time constant of the average the levels are worked out against here: a passage, not a bar. */
export const LONG_RUN_SECONDS = 30;
/**
 * The most a band's level is taken to be. When sound starts out of silence Butterchurn has no
 * average to measure it against yet, and reports hundreds of times the average for an instant.
 * A drum hit reads several times the average and must be followed as it is, so this is well
 * above that.
 */
export const LEVEL_CEILING = 16;
/** How far Butterchurn's average is ever taken to be from the slow one, as a ratio either way. */
const MAX_AVERAGE_RATIO = 8;
/** A long frame is followed in steps no longer than this, so one hitch cannot overshoot. */
const MAX_STEP_SECONDS = 0.25;

/** Per band, the natural log of Butterchurn's average over the slow one. */
export interface LongRunState {
  bass: number;
  mid: number;
  treble: number;
}

/** Nothing heard yet: the two averages are taken to agree. */
export const RESTING_LONG_RUN: Readonly<LongRunState> = Object.freeze({ bass: 0, mid: 0, treble: 0 });

const LOG_LIMIT = Math.log(MAX_AVERAGE_RATIO);

/** One band, one step: the new log ratio of the averages. */
function followBand(logRatio: number, level: number, stepSeconds: number): number {
  const heard = Math.min(LEVEL_CEILING, Math.max(0, level));
  const butterchurnRises = (heard - 1) / BUTTERCHURN_AVERAGE_SECONDS;
  const slowRises = (heard * Math.exp(logRatio) - 1) / LONG_RUN_SECONDS;
  return Math.min(LOG_LIMIT, Math.max(-LOG_LIMIT, logRatio + (butterchurnRises - slowRises) * stepSeconds));
}

function bandLevel(logRatio: number, level: number): number {
  return Math.min(LEVEL_CEILING, Math.max(0, level)) * Math.exp(logRatio);
}

/**
 * One frame: the overall level (the mean of the three bands) measured against the slow
 * average, and the state to carry on from. A frame with no usable time or with a level that
 * is not a number changes nothing and reads as the last state would.
 */
export function longRunLevel(
  state: LongRunState,
  levels: AudioLevels,
  deltaSeconds: number,
): { state: LongRunState; level: number } {
  const usable = deltaSeconds > 0 && [levels.bass, levels.mid, levels.treble].every(Number.isFinite);
  const stepSeconds = usable ? Math.min(MAX_STEP_SECONDS, deltaSeconds) : 0;
  const next: LongRunState = usable
    ? {
        bass: followBand(state.bass, levels.bass, stepSeconds),
        mid: followBand(state.mid, levels.mid, stepSeconds),
        treble: followBand(state.treble, levels.treble, stepSeconds),
      }
    : state;
  const heard = usable ? levels : { bass: 1, mid: 1, treble: 1 };
  const level =
    (bandLevel(next.bass, heard.bass) + bandLevel(next.mid, heard.mid) + bandLevel(next.treble, heard.treble)) / 3;
  return { state: next, level };
}
