import { describe, expect, it } from "vitest";
import {
  BUTTERCHURN_AVERAGE_SECONDS,
  LEVEL_CEILING,
  LONG_RUN_SECONDS,
  RESTING_LONG_RUN,
  longRunLevel,
  type LongRunState,
} from "../src/web/longRunLevel";
import { beatLoudness, createButterchurnModel } from "./butterchurnLevels";

const FRAMES_PER_SECOND = 72;
const FRAME = 1 / FRAMES_PER_SECOND;

/** Plays sound of the given loudness over time through Butterchurn's levels and reads the long-run level at the end. */
function play(loudnessAt: (seconds: number) => number, seconds: number, framesPerSecond = FRAMES_PER_SECOND) {
  const hear = createButterchurnModel(framesPerSecond, loudnessAt(0));
  let state: LongRunState = RESTING_LONG_RUN;
  let level = 1;
  let butterchurn = 1;
  for (let frame = 0; frame < seconds * framesPerSecond; frame++) {
    const levels = hear(loudnessAt(frame / framesPerSecond));
    butterchurn = levels.bass;
    ({ state, level } = longRunLevel(state, levels, 1 / framesPerSecond));
  }
  return { state, level, butterchurn };
}

/** Steady for 30 s, then a quarter as loud. */
const thenAQuarter = (seconds: number) => (seconds < 30 ? 1 : 0.25);

describe("longRunLevel", () => {
  it("knows the time constant of Butterchurn's own average: about four seconds", () => {
    expect(BUTTERCHURN_AVERAGE_SECONDS).toBeCloseTo(4.15, 2);
    expect(LONG_RUN_SECONDS).toBeGreaterThan(5 * BUTTERCHURN_AVERAGE_SECONDS);
  });

  it("reads steady sound as 1, as Butterchurn does, however loud it is", () => {
    expect(play(() => 1, 60).level).toBeCloseTo(1, 2);
    expect(play(() => 0.1, 60).level).toBeCloseTo(1, 1);
  });

  it("still reads a quiet passage as quiet ten seconds in, when Butterchurn reads it as nearly normal", () => {
    const tenSecondsIn = play(thenAQuarter, 40);
    expect(tenSecondsIn.butterchurn).toBeGreaterThan(0.75);
    expect(tenSecondsIn.level).toBeLessThan(0.4);
  });

  it("is the sound measured against an average with the long time constant", () => {
    // After ten seconds at a quarter, such an average has come down from 1 towards 0.25.
    const slowAverage = 0.25 + 0.75 * Math.exp(-10 / LONG_RUN_SECONDS);
    expect(play(thenAQuarter, 40).level).toBeCloseTo(0.25 / slowAverage, 1);
  });

  it("comes round to reading a new loudness as normal, given long enough", () => {
    expect(play(thenAQuarter, 30 + 6 * LONG_RUN_SECONDS).level).toBeCloseTo(1, 1);
  });

  it("reads the same whatever the frame rate", () => {
    const fast = play(thenAQuarter, 40, 90).level;
    expect(play(thenAQuarter, 40, 30).level).toBeCloseTo(fast, 1);
    expect(play(thenAQuarter, 40, 15).level).toBeCloseTo(fast, 1);
  });

  it("follows a drum beat without drifting: the hits read high and the average of it all stays 1", () => {
    const hear = createButterchurnModel(FRAMES_PER_SECOND);
    let state: LongRunState = RESTING_LONG_RUN;
    let total = 0;
    const frames = 120 * FRAMES_PER_SECOND;
    for (let frame = 0; frame < frames; frame++) {
      const heard = longRunLevel(state, hear(beatLoudness(frame * FRAME)), FRAME);
      state = heard.state;
      if (frame >= frames / 2) total += heard.level;
    }
    expect(total / (frames / 2)).toBeCloseTo(1, 1);
  });

  it("does not take Butterchurn's instant of enormous level at its word", () => {
    const spike = { bass: 800, mid: 800, treble: 800 };
    const heard = longRunLevel(RESTING_LONG_RUN, spike, FRAME);
    expect(heard.level).toBeLessThanOrEqual(LEVEL_CEILING * 1.5);
    let state = heard.state;
    for (let frame = 0; frame < 2 * FRAMES_PER_SECOND; frame++) state = longRunLevel(state, spike, FRAME).state;
    // However long it lasts, the two averages are never taken to be far apart.
    expect(Math.abs(state.bass)).toBeLessThanOrEqual(Math.log(8) + 1e-9);
  });

  it("takes a long frame in short steps, so one hitch cannot throw it", () => {
    const quiet = { bass: 0.2, mid: 0.2, treble: 0.2 };
    const hitch = longRunLevel(RESTING_LONG_RUN, quiet, 5).state;
    const frame = longRunLevel(RESTING_LONG_RUN, quiet, 0.25).state;
    expect(hitch).toEqual(frame);
  });

  it("is left as it was by a frame with no usable time or a level that is not a number", () => {
    const state: LongRunState = { bass: -0.4, mid: 0.1, treble: 0 };
    expect(longRunLevel(state, { bass: 3, mid: 3, treble: 3 }, 0).state).toBe(state);
    expect(longRunLevel(state, { bass: Number.NaN, mid: 1, treble: 1 }, FRAME).state).toBe(state);
  });
});
