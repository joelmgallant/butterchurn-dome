import { describe, expect, it } from "vitest";
import { BEAT_MIN_GAP_SECONDS, RESTING_BEAT, detectBeat, type BeatState } from "../src/web/beat";

const FRAME = 1 / 90;

/** Feeds the detector one bass level per frame and counts the beats it reports. */
function listen(levels: readonly number[], start: BeatState = RESTING_BEAT) {
  let state = start;
  const beatFrames: number[] = [];
  levels.forEach((bass, frame) => {
    const result = detectBeat(state, bass, FRAME);
    state = result.state;
    if (result.beat) beatFrames.push(frame);
  });
  return { state, beatFrames };
}

const steady = (level: number, seconds: number) => new Array<number>(Math.round(seconds / FRAME)).fill(level);

describe("detectBeat", () => {
  it("fires when the bass jumps above its running average", () => {
    const { beatFrames } = listen([...steady(1, 2), 2.5]);
    expect(beatFrames).toEqual([steady(1, 2).length]);
  });

  it("does not fire on a steady level, however loud", () => {
    expect(listen(steady(1, 5)).beatFrames).toEqual([]);
    expect(listen(steady(4, 10)).beatFrames.filter((frame) => frame * FRAME > 3)).toEqual([]);
  });

  it("does not fire on a rise too small to be a beat", () => {
    expect(listen([...steady(1, 2), 1.15]).beatFrames).toEqual([]);
  });

  it("does not fire on silence, or on noise far below the song's own average", () => {
    expect(listen(steady(0, 5)).beatFrames).toEqual([]);
    const noise = Array.from({ length: 450 }, (_unused, frame) => (frame % 7 === 0 ? 0.3 : 0.01));
    expect(listen(noise, { average: 0.01, sinceBeat: 100 }).beatFrames).toEqual([]);
  });

  it("does not fire twice inside the minimum gap, so a held note is one beat", () => {
    const { beatFrames } = listen([...steady(1, 2), ...steady(3, BEAT_MIN_GAP_SECONDS / 2)]);
    expect(beatFrames).toHaveLength(1);
  });

  it("never fires more often than the minimum gap allows, whatever it is fed", () => {
    const frantic = Array.from({ length: 900 }, (_unused, frame) => (frame % 2 === 0 ? 5 : 0.2));
    const { beatFrames } = listen(frantic);
    expect(beatFrames.length).toBeGreaterThan(1);
    for (let beat = 1; beat < beatFrames.length; beat++) {
      expect((beatFrames[beat] - beatFrames[beat - 1]) * FRAME).toBeGreaterThanOrEqual(BEAT_MIN_GAP_SECONDS - 1e-9);
    }
  });

  it("fires on each beat of a steady pulse", () => {
    const bar = [...steady(3, 0.1), ...steady(0.6, 0.4)];
    const { beatFrames } = listen([...steady(1, 2), ...bar, ...bar, ...bar, ...bar]);
    expect(beatFrames).toHaveLength(4);
  });

  it("counts the seconds since the last beat, for whatever follows one", () => {
    const { state } = listen([...steady(1, 2), 2.5, ...steady(1, 0.5)]);
    expect(state.sinceBeat).toBeCloseTo(0.5, 1);
  });

  it("is left as it was by a frame with no usable time or a level that is not a number", () => {
    const state: BeatState = { average: 1, sinceBeat: 3 };
    expect(detectBeat(state, 5, 0)).toEqual({ state, beat: false });
    expect(detectBeat(state, Number.NaN, FRAME)).toEqual({ state, beat: false });
  });
});
