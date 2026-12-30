import { describe, expect, it } from "vitest";
import {
  MOMENT_LEVEL_CEILING,
  MOMENT_MIN_GAP_SECONDS,
  MOMENT_QUIET_SECONDS,
  RESTING_MOMENT,
  detectMoment,
  type MomentState,
} from "../src/web/moment";

const FRAME = 1 / 90;
const QUIET = 0.4;
const LOUD = 2.2;

/** The page some while after it opened: nothing heard yet, and free to call a big moment. */
const LISTENING: MomentState = { ...RESTING_MOMENT, sinceMoment: 60 };

/** A stretch of music at one overall level, as [level, seconds]. */
type Stretch = readonly [level: number, seconds: number];

/** Plays the stretches one after another and reports when (in seconds) each big moment came. */
function listen(stretches: readonly Stretch[], start: MomentState = LISTENING) {
  let state = start;
  let elapsed = 0;
  const moments: number[] = [];
  for (const [level, seconds] of stretches) {
    for (let frame = 0; frame < Math.round(seconds / FRAME); frame++) {
      const result = detectMoment(state, { bass: level, mid: level, treble: level }, FRAME);
      state = result.state;
      elapsed += FRAME;
      if (result.moment) moments.push(elapsed);
    }
  }
  return { state, moments };
}

describe("detectMoment", () => {
  it("fires when the level jumps well above its recent average after a quiet stretch: a drop", () => {
    const { moments } = listen([[1, 10], [QUIET, 6], [LOUD, 3]]);
    expect(moments).toHaveLength(1);
    expect(moments[0]).toBeGreaterThan(16);
    expect(moments[0]).toBeLessThan(16.5);
  });

  it("needs at least 4 s of quiet first", () => {
    expect(MOMENT_QUIET_SECONDS).toBe(4);
    expect(listen([[1, 10], [QUIET, 2], [LOUD, 3]]).moments).toEqual([]);
    expect(listen([[1, 10], [QUIET, 4.5], [LOUD, 3]]).moments).toHaveLength(1);
  });

  it("never fires on steady loud music, from its first note on", () => {
    expect(listen([[3, 120]]).moments).toEqual([]);
    expect(listen([[1, 10], [3, 120]]).moments).toEqual([]);
  });

  it("never fires on steady quiet music", () => {
    expect(listen([[QUIET, 120]]).moments).toEqual([]);
    expect(listen([[1, 10], [QUIET, 120]]).moments).toEqual([]);
  });

  it("never fires on silence, whether it reads as average or as nothing", () => {
    expect(listen([[1, 120]]).moments).toEqual([]);
    expect(listen([[0, 120]]).moments).toEqual([]);
  });

  it("never fires on a steady beat, however hard it hits", () => {
    const bars: Stretch[] = Array.from({ length: 240 }, (_unused, beat) => [beat % 2 === 0 ? 3 : 0.5, 0.25] as const);
    expect(listen(bars).moments).toEqual([]);
  });

  it("does not take a small rise out of a quiet stretch for a drop", () => {
    expect(listen([[1, 10], [QUIET, 6], [QUIET * 1.3, 3]]).moments).toEqual([]);
    // Well above the quiet stretch, and still below the song's own average.
    expect(listen([[1, 10], [0.2, 8], [0.8, 3]]).moments).toEqual([]);
  });

  it("wants the quiet unbroken: two short quiet stretches do not add up to a long one", () => {
    expect(listen([[1, 10], [QUIET, 3], [1.2, 1.5], [QUIET, 3], [LOUD, 3]]).moments).toEqual([]);
  });

  it("is not thrown by the instant of enormous level Butterchurn reports when sound starts out of silence", () => {
    // Silence reads as 1; the first frames of sound read as hundreds of times the average.
    const start = listen([[1, 5], [800, 0.1], [1, 10]]);
    expect(start.moments).toEqual([]);
    expect(start.state.average).toBeLessThan(MOMENT_LEVEL_CEILING);
    // Ten seconds on it hears a drop as it would have without the start.
    expect(listen([[QUIET, 6], [LOUD, 3]], start.state).moments).toHaveLength(1);
    // And the quiet it has been counting since is real quiet, not the long way down from the spike.
    expect(listen([[1.6, 3]], start.state).moments).toEqual([]);
  });

  it("calls nothing a big moment in the page's first 20 s, when the levels are still finding their feet", () => {
    const drop: Stretch[] = [[1, 4], [QUIET, 6], [LOUD, 3]];
    expect(listen(drop).moments).toHaveLength(1);
    expect(listen(drop, RESTING_MOMENT).moments).toEqual([]);
    expect(listen([[1, 14], [QUIET, 6], [LOUD, 3]], RESTING_MOMENT).moments).toHaveLength(1);
  });

  it("fires at most once every 20 s", () => {
    expect(MOMENT_MIN_GAP_SECONDS).toBe(20);
    const drop: Stretch[] = [[QUIET, 6], [LOUD, 3]];
    const { moments } = listen([[1, 10], ...drop, ...drop, [1, 12], ...drop]);
    // The second drop is 9 s after the first and is let go; the third is 30 s after it.
    expect(moments).toHaveLength(2);
    expect(moments[1] - moments[0]).toBeGreaterThanOrEqual(MOMENT_MIN_GAP_SECONDS);
  });

  it("is left as it was by a frame with no usable time or levels that are not numbers", () => {
    const state: MomentState = { level: 0.4, average: 0.9, quietSeconds: 5, riseSeconds: 0, sinceMoment: 30 };
    expect(detectMoment(state, { bass: 3, mid: 3, treble: 3 }, 0)).toEqual({ state, moment: false });
    expect(detectMoment(state, { bass: Number.NaN, mid: 1, treble: 1 }, FRAME)).toEqual({ state, moment: false });
  });
});
