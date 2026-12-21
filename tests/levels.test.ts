import { describe, expect, it } from "vitest";
import { NEUTRAL_LEVELS, bandLevels } from "../src/web/levels";

const raw = (bass: number, mid: number, treb: number) => ({ bass, mid, treb, bass_att: 9, mid_att: 9, treb_att: 9 });

describe("bandLevels", () => {
  it("takes the unsmoothed bass, mid and treble", () => {
    expect(bandLevels(raw(1.5, 0.75, 2))).toEqual({ bass: 1.5, mid: 0.75, treble: 2 });
  });

  it("is neutral at average loudness", () => {
    expect(NEUTRAL_LEVELS).toEqual({ bass: 1, mid: 1, treble: 1 });
  });

  it("replaces a level that is not a finite number with the neutral one", () => {
    expect(bandLevels(raw(Number.NaN, Number.POSITIVE_INFINITY, 0.5))).toEqual({ bass: 1, mid: 1, treble: 0.5 });
    expect(bandLevels({} as ReturnType<typeof raw>)).toEqual(NEUTRAL_LEVELS);
  });

  it("never goes negative", () => {
    expect(bandLevels(raw(-2, 0, 1)).bass).toBe(0);
  });
});
