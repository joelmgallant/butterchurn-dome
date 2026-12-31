import { RESTING_LONG_RUN, longRunLevel, type LongRunState } from "./longRunLevel";
import { smoothLevel } from "./scenes/smoothing";
import type { AudioLevels } from "./scenes/types";

/** How long the level must have stayed quiet for what follows to be a drop. */
export const MOMENT_QUIET_SECONDS = 4;
/**
 * Quiet is the level below this share of the song's long-run average. Measured against the
 * recent average instead, a quiet passage would stop counting as quiet once the average had
 * come down to meet it, a few seconds in.
 */
export const MOMENT_QUIET_SHARE = 0.7;
/** How far above its recent average the level must jump. */
export const MOMENT_JUMP = 1.5;
/**
 * The level is measured against the song's long-run average, which is 1. A drop is louder
 * than that: a rise from very quiet to merely quiet is not one.
 */
export const MOMENT_FLOOR = 1;
/**
 * The most a frame's level is taken to be, so that the instant of enormous level Butterchurn
 * reports when sound starts out of silence does not hold the recent average up for long
 * afterwards, with everything after it counting as quiet.
 */
export const MOMENT_LEVEL_CEILING = 4;
/** Big moments closer together than this are let go, so the swarm is not forever changing shape. */
export const MOMENT_MIN_GAP_SECONDS = 20;
/**
 * How far back the recent average looks. Short, so that four seconds of quiet bring it most of
 * the way down and the music coming back at its old level is a jump above it.
 */
const RECENT_AVERAGE_SECONDS = 4;
/** The level is smoothed over about a beat first, so one loud frame is not a drop. */
const LEVEL_SMOOTHING_SECONDS = 0.3;
/**
 * Quiet is judged on the level smoothed over a few beats. Over one beat the level of perfectly
 * steady music swings from next to nothing between drum hits to several times its average on
 * them, and each gap would begin a quiet stretch and each hit end one.
 */
const LOUDNESS_SMOOTHING_SECONDS = 1.5;
/**
 * How long after the quiet ends a jump still counts as coming out of it: the music can take a
 * beat or two to climb past its long-run average.
 */
const MOMENT_RISE_SECONDS = 0.5;

export interface MomentState {
  /** What it takes to measure the levels against a long-run average: see longRunLevel.ts. */
  longRun: LongRunState;
  /** The overall level, smoothed over about a beat. */
  level: number;
  /** The overall level, smoothed over a few beats: what quiet is judged on. */
  loudness: number;
  /** The level's recent average. */
  average: number;
  /** How long the level stayed quiet, without a break, in the latest quiet stretch. */
  quietSeconds: number;
  /** How long the level has been back up since that stretch; 0 during it. */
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
  longRun: RESTING_LONG_RUN,
  level: 1,
  loudness: 1,
  average: 1,
  quietSeconds: 0,
  riseSeconds: 0,
  sinceMoment: 0,
});

/**
 * One frame of listening for a big musical moment: the overall level jumping well above its
 * recent average after a quiet stretch, which is what a drop after a quiet passage is. The
 * level is the three bands' mean, measured against a long-run average and not Butterchurn's
 * own quick one, which would have a quiet passage read as normal again within seconds.
 *
 * Steady music, loud or quiet, never has the quiet stretch: against its own long-run average
 * it is neither. Music that gets louder and stays louder has the jump without the stretch.
 * Silence has the stretch and no jump; a song that starts after four seconds of it has both,
 * and counts. Pure, and written in elapsed time, so it hears the same at any frame rate.
 */
export function detectMoment(
  state: MomentState,
  levels: AudioLevels,
  deltaSeconds: number,
): { state: MomentState; moment: boolean } {
  const overall = longRunLevel(state.longRun, levels, deltaSeconds);
  if (!(deltaSeconds > 0) || overall.state === state.longRun) return { state, moment: false };
  const heard = Math.min(MOMENT_LEVEL_CEILING, overall.level);
  const level = smoothLevel(state.level, heard, deltaSeconds, LEVEL_SMOOTHING_SECONDS);
  const loudness = smoothLevel(state.loudness, heard, deltaSeconds, LOUDNESS_SMOOTHING_SECONDS);
  const sinceMoment = state.sinceMoment + deltaSeconds;
  const jumped = level > MOMENT_FLOOR && level > state.average * MOMENT_JUMP;
  const moment = jumped && state.quietSeconds >= MOMENT_QUIET_SECONDS && sinceMoment >= MOMENT_MIN_GAP_SECONDS;
  return {
    state: {
      longRun: overall.state,
      level,
      average: smoothLevel(state.average, level, deltaSeconds, RECENT_AVERAGE_SECONDS),
      loudness,
      ...quietStretch(state, loudness < MOMENT_QUIET_SHARE, moment, deltaSeconds),
      sinceMoment: moment ? 0 : sinceMoment,
    },
    moment,
  };
}

/**
 * The quiet stretch, a frame on. It must be unbroken: once the music has come back up, going
 * quiet again starts a new stretch from nothing, so two short dips do not add up to a long
 * one. It is forgotten soon after the music comes back up, and at once when it has been used
 * for a big moment.
 */
function quietStretch(
  state: MomentState,
  quiet: boolean,
  moment: boolean,
  deltaSeconds: number,
): Pick<MomentState, "quietSeconds" | "riseSeconds"> {
  if (moment) return { quietSeconds: 0, riseSeconds: 0 };
  if (quiet) return { quietSeconds: (state.riseSeconds > 0 ? 0 : state.quietSeconds) + deltaSeconds, riseSeconds: 0 };
  const riseSeconds = state.riseSeconds + deltaSeconds;
  return { quietSeconds: riseSeconds > MOMENT_RISE_SECONDS ? 0 : state.quietSeconds, riseSeconds };
}
