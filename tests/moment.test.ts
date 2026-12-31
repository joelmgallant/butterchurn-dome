import { describe, expect, it } from "vitest";
import {
  MOMENT_MIN_GAP_SECONDS,
  MOMENT_QUIET_SECONDS,
  RESTING_MOMENT,
  detectMoment,
  type MomentState,
} from "../src/web/moment";
import { beatLoudness, createButterchurnModel } from "./butterchurnLevels";

/** A stretch of music at one volume, as [volume, seconds]. Volume 1 is the song's usual. */
type Stretch = readonly [volume: number, seconds: number];

/** The page some while after it opened: nothing heard yet, and free to call a big moment. */
const LISTENING: MomentState = { ...RESTING_MOMENT, sinceMoment: 60 };
const USUAL: Stretch = [1, 30];
const QUIET = 0.25;

interface Listening {
  framesPerSecond?: number;
  /** A drum beat under the music; without one the sound is perfectly even. */
  beat?: boolean;
  start?: MomentState;
}

/**
 * Plays the stretches one after another, through the levels Butterchurn would report for
 * them, and gives the times (in seconds) of the big moments heard.
 */
function listen(stretches: readonly Stretch[], { framesPerSecond = 72, beat = true, start = LISTENING }: Listening = {}) {
  const hear = createButterchurnModel(framesPerSecond);
  let state = start;
  let elapsed = 0;
  const moments: number[] = [];
  for (const [volume, seconds] of stretches) {
    for (let frame = 0; frame < Math.round(seconds * framesPerSecond); frame++) {
      const result = detectMoment(state, hear(volume * (beat ? beatLoudness(elapsed) : 1)), 1 / framesPerSecond);
      state = result.state;
      elapsed += 1 / framesPerSecond;
      if (result.moment) moments.push(elapsed);
    }
  }
  return { state, moments };
}

describe("detectMoment", () => {
  it("fires when the music comes back in after a quiet passage: a drop", () => {
    const { moments } = listen([USUAL, [QUIET, 8], [1, 5]]);
    expect(moments).toHaveLength(1);
    expect(moments[0]).toBeGreaterThan(38);
    expect(moments[0]).toBeLessThan(40.5);
  });

  it("hears a drop after a breakdown of any ordinary length, not only a short one", () => {
    // Butterchurn's own levels read a quiet passage as normal again within ten seconds.
    for (const breakdownSeconds of [5, 15, 25, 40]) {
      const { moments } = listen([USUAL, [QUIET, breakdownSeconds], [1, 5]]);
      expect(moments, `after ${breakdownSeconds} s of quiet`).toHaveLength(1);
      expect(moments[0]).toBeGreaterThan(30 + breakdownSeconds);
    }
    expect(listen([USUAL, [0.5, 15], [1, 5]]).moments).toHaveLength(1);
  });

  it("hears the same at a low frame rate, and with no beat in the music", () => {
    expect(listen([USUAL, [QUIET, 15], [1, 5]], { framesPerSecond: 20 }).moments).toHaveLength(1);
    expect(listen([USUAL, [QUIET, 15], [1, 5]], { beat: false }).moments).toHaveLength(1);
  });

  it("needs at least 4 s of quiet first", () => {
    expect(MOMENT_QUIET_SECONDS).toBe(4);
    expect(listen([USUAL, [QUIET, 2], [1, 5]]).moments).toEqual([]);
    expect(listen([USUAL, [QUIET, 3], [1, 5]]).moments).toEqual([]);
  });

  it("wants the quiet unbroken: two short quiet stretches do not add up to a long one", () => {
    expect(listen([USUAL, [QUIET, 3], [1, 3], [QUIET, 3], [1, 5]]).moments).toEqual([]);
  });

  it("never fires on steady music, loud or quiet, from its first note on", () => {
    expect(listen([[1, 180]]).moments).toEqual([]);
    expect(listen([[6, 180]]).moments).toEqual([]);
    expect(listen([[0.05, 180]]).moments).toEqual([]);
    expect(listen([[1, 180]], { beat: false }).moments).toEqual([]);
  });

  it("never fires on music that gets louder and stays louder: there was no quiet first", () => {
    expect(listen([USUAL, [2, 60]]).moments).toEqual([]);
    expect(listen([USUAL, [4, 60]]).moments).toEqual([]);
  });

  it("never fires on music that gets quieter and stays quieter: there is no jump", () => {
    expect(listen([USUAL, [QUIET, 120]]).moments).toEqual([]);
  });

  it("does not take a passage that is only a little quieter for a quiet one", () => {
    expect(listen([USUAL, [0.8, 15], [1, 5]]).moments).toEqual([]);
  });

  it("never fires on silence, and takes a song starting after it for the big moment it is", () => {
    expect(listen([USUAL, [0, 120]]).moments).toEqual([]);
    const afterSilence = listen([USUAL, [0, 10], [1, 5]]).moments;
    expect(afterSilence).toHaveLength(1);
    expect(afterSilence[0]).toBeGreaterThan(40);
    // A gap too short to be a quiet passage is not one.
    expect(listen([USUAL, [0, 3], [1, 5]]).moments).toEqual([]);
  });

  it("never fires on a page that has no sound at all: every band reads 1, or reads nothing", () => {
    for (const level of [1, 0]) {
      let state = LISTENING;
      for (let frame = 0; frame < 120 * 72; frame++) {
        const result = detectMoment(state, { bass: level, mid: level, treble: level }, 1 / 72);
        expect(result.moment).toBe(false);
        state = result.state;
      }
    }
  });

  it("calls nothing a big moment in the page's first 20 s, when the levels are still finding their feet", () => {
    const earlyDrop: Stretch[] = [[1, 8], [QUIET, 6], [1, 5]];
    expect(listen(earlyDrop).moments).toHaveLength(1);
    expect(listen(earlyDrop, { start: RESTING_MOMENT }).moments).toEqual([]);
    expect(listen([[1, 20], [QUIET, 6], [1, 5]], { start: RESTING_MOMENT }).moments).toHaveLength(1);
  });

  it("is not thrown by the instant of enormous level Butterchurn reports when sound starts out of silence", () => {
    let state = LISTENING;
    const frames: [level: number, count: number][] = [[1, 5 * 72], [800, 7], [1, 10 * 72]];
    for (const [level, count] of frames) {
      for (let frame = 0; frame < count; frame++) {
        const result = detectMoment(state, { bass: level, mid: level, treble: level }, 1 / 72);
        expect(result.moment).toBe(false);
        state = result.state;
      }
    }
    // Ten seconds on, nothing is left of it: the music reads as usual and is not quiet.
    expect(state.level).toBeCloseTo(1, 0);
    expect(state.quietSeconds).toBe(0);
  });

  it("fires at most once every 20 s", () => {
    expect(MOMENT_MIN_GAP_SECONDS).toBe(20);
    const drop: Stretch[] = [[QUIET, 6], [1, 3]];
    const { moments } = listen([USUAL, ...drop, ...drop, [1, 12], ...drop, [1, 2]]);
    // The second drop is 9 s after the first and is let go; the third is 27 s after it.
    expect(moments).toHaveLength(2);
    expect(moments[1] - moments[0]).toBeGreaterThanOrEqual(MOMENT_MIN_GAP_SECONDS);
  });

  it("is left as it was by a frame with no usable time or levels that are not numbers", () => {
    const { state } = listen([USUAL, [QUIET, 6]]);
    expect(detectMoment(state, { bass: 3, mid: 3, treble: 3 }, 0)).toEqual({ state, moment: false });
    expect(detectMoment(state, { bass: Number.NaN, mid: 1, treble: 1 }, 1 / 72)).toEqual({ state, moment: false });
  });
});
