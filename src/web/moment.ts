import { smoothLevel } from "./scenes/smoothing";
import type { AudioLevels } from "./scenes/types";

/** How long the level must have stayed below its recent average for what follows to be a drop. */
export const MOMENT_QUIET_SECONDS = 4;
/** How far above its recent average the level must jump. */
export const MOMENT_JUMP = 1.5;
/**
 * The levels are relative to the song's own long-run average, which is 1. A drop is louder
 * than that: a rise from very quiet to merely quiet is not one.
 */
export const MOMENT_FLOOR = 1;
/**
 * The most a frame's level is taken to be. When sound starts out of silence Butterchurn has no
 * average to measure it against yet, and reports hundreds of times the average for an instant.
 * Taken at its word, one such frame would hold the recent average up for most of a minute, and
 * everything after it would count as quiet.
 */
export const MOMENT_LEVEL_CEILING = 4;
/** Big moments closer together than this are let go, so the swarm is not forever changing shape. */
export const MOMENT_MIN_GAP_SECONDS = 20;
/** How far back the recent average looks: across a verse, not a bar. */
const RECENT_AVERAGE_SECONDS = 8;
/** The level is smoothed over about a beat first, so one loud frame is neither a drop nor the end of a quiet stretch. */
const LEVEL_SMOOTHING_SECONDS = 0.3;
/**
 * How long after the level comes back up to its average a jump still counts as coming out of
 * the quiet stretch: the smoothed level takes a moment to climb from the one to the other.
 */
const MOMENT_RISE_SECONDS = 0.5;

export interface MomentState {
  /** The overall level, smoothed over about a beat. */
  level: number;
  /** The level's recent average. */
  average: number;
  /** How long the level stayed below its recent average, without a break, in the latest quiet stretch. */
  quietSeconds: number;
  /** How long the level has been back at or above its average since that stretch; 0 during it. */
  riseSeconds: number;
  /** Seconds since the last big moment. */
  sinceMoment: number;
}

/**
 * The page as it opens: nothing heard yet. The gap is counted from here, as if a big moment
 * had just been, because the first levels are not music: Butterchurn reports nothing at all
 * until its averages settle, then a jump when the sound arrives.
 */
export const RESTING_MOMENT: Readonly<MomentState> = Object.freeze({
  level: 1,
  average: 1,
  quietSeconds: 0,
  riseSeconds: 0,
  sinceMoment: 0,
});

/**
 * One frame of listening for a big musical moment: the overall level jumping well above its
 * recent average after a stretch below it, which is what a drop after a quiet passage is.
 * Steady music, loud or quiet, never has the stretch below; silence never has the jump. Pure,
 * and written in elapsed time, so it hears the same at any frame rate.
 */
export function detectMoment(
  state: MomentState,
  levels: AudioLevels,
  deltaSeconds: number,
): { state: MomentState; moment: boolean } {
  const overall = (levels.bass + levels.mid + levels.treble) / 3;
  if (!(deltaSeconds > 0) || !Number.isFinite(overall)) return { state, moment: false };
  const heard = Math.min(MOMENT_LEVEL_CEILING, overall);
  const level = smoothLevel(state.level, heard, deltaSeconds, LEVEL_SMOOTHING_SECONDS);
  const sinceMoment = state.sinceMoment + deltaSeconds;
  const jumped = level > MOMENT_FLOOR && level > state.average * MOMENT_JUMP;
  const moment = jumped && state.quietSeconds >= MOMENT_QUIET_SECONDS && sinceMoment >= MOMENT_MIN_GAP_SECONDS;
  return {
    state: {
      level,
      average: smoothLevel(state.average, level, deltaSeconds, RECENT_AVERAGE_SECONDS),
      ...quietStretch(state, level < state.average, moment, deltaSeconds),
      sinceMoment: moment ? 0 : sinceMoment,
    },
    moment,
  };
}

/**
 * The quiet stretch, a frame on. It must be unbroken: once the level has come back up, going
 * below again starts a new stretch from nothing, which is what keeps a steady beat, forever
 * crossing its own average, from adding up to one. It is forgotten soon after the level comes
 * back up, and at once when it has been used for a big moment.
 */
function quietStretch(
  state: MomentState,
  below: boolean,
  moment: boolean,
  deltaSeconds: number,
): Pick<MomentState, "quietSeconds" | "riseSeconds"> {
  if (moment) return { quietSeconds: 0, riseSeconds: 0 };
  if (below) return { quietSeconds: (state.riseSeconds > 0 ? 0 : state.quietSeconds) + deltaSeconds, riseSeconds: 0 };
  const riseSeconds = state.riseSeconds + deltaSeconds;
  return { quietSeconds: riseSeconds > MOMENT_RISE_SECONDS ? 0 : state.quietSeconds, riseSeconds };
}
