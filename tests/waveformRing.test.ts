import { describe, expect, it } from "vitest";
import {
  OLDEST_ROW_V,
  WAVEFORM_ROWS,
  WAVEFORM_SAMPLES,
  newestRowAfter,
  newestRowOffset,
  reduceWaveform,
  rowAtAge,
  rowUpdateRange,
  rowWrittenNext,
  uploadFor,
} from "../src/web/waveformRing";

const SOURCE_SAMPLES = 1024;

describe("reduceWaveform", () => {
  it("reduces 1024 samples to 128", () => {
    expect(reduceWaveform(new Uint8Array(SOURCE_SAMPLES).fill(128))).toHaveLength(WAVEFORM_SAMPLES);
  });

  it("keeps silence at the rest value", () => {
    const reduced = reduceWaveform(new Uint8Array(SOURCE_SAMPLES).fill(128));
    expect([...reduced].every((sample) => sample === 128)).toBe(true);
  });

  it("makes each output the rounded mean of its eight inputs", () => {
    const mono = new Uint8Array(SOURCE_SAMPLES).fill(128);
    mono.set([10, 20, 30, 40, 50, 60, 70, 80], 0);
    mono.set([0, 0, 0, 0, 0, 0, 0, 3], 8);
    mono.set([255, 255, 255, 255, 255, 255, 255, 255], SOURCE_SAMPLES - 8);
    const reduced = reduceWaveform(mono);
    expect(reduced[0]).toBe(45);
    // 3 / 8 = 0.375 rounds down.
    expect(reduced[1]).toBe(0);
    expect(reduced[2]).toBe(128);
    expect(reduced[WAVEFORM_SAMPLES - 1]).toBe(255);
  });

  it("rounds a mean of one half upwards", () => {
    const mono = new Uint8Array(SOURCE_SAMPLES).fill(128);
    mono.set([1, 1, 1, 1, 0, 0, 0, 0], 0);
    expect(reduceWaveform(mono)[0]).toBe(1);
  });

  it("writes into the row it is given", () => {
    const row = new Uint8Array(WAVEFORM_SAMPLES);
    expect(reduceWaveform(new Uint8Array(SOURCE_SAMPLES).fill(200), row)).toBe(row);
    expect(row[77]).toBe(200);
  });

  it("spreads a shorter waveform over the whole row without reading out of range", () => {
    const mono = Uint8Array.from({ length: 256 }, (_, index) => (index < 128 ? 100 : 200));
    const reduced = reduceWaveform(mono);
    expect(reduced).toHaveLength(WAVEFORM_SAMPLES);
    expect(reduced[0]).toBe(100);
    expect(reduced[63]).toBe(100);
    expect(reduced[64]).toBe(200);
    expect(reduced[WAVEFORM_SAMPLES - 1]).toBe(200);
  });

  it("repeats samples when the waveform is shorter than the row", () => {
    const reduced = reduceWaveform(Uint8Array.from([10, 250]));
    expect(reduced[0]).toBe(10);
    expect(reduced[63]).toBe(10);
    expect(reduced[64]).toBe(250);
    expect(reduced[WAVEFORM_SAMPLES - 1]).toBe(250);
  });

  it("averages a longer waveform over the whole row", () => {
    const mono = Uint8Array.from({ length: 2048 }, (_, index) => (index < 1024 ? 60 : 180));
    const reduced = reduceWaveform(mono);
    expect(reduced[0]).toBe(60);
    expect(reduced[WAVEFORM_SAMPLES - 1]).toBe(180);
  });

  it("is silent for an empty waveform", () => {
    expect([...reduceWaveform(new Uint8Array(0))].every((sample) => sample === 128)).toBe(true);
  });
});

describe("the history ring", () => {
  it("starts with row 0 as the newest", () => {
    expect(newestRowAfter(0)).toBe(0);
  });

  it("writes each new row just below the newest, so older rows follow it upwards", () => {
    expect(rowWrittenNext(0)).toBe(WAVEFORM_ROWS - 1);
    expect(rowWrittenNext(WAVEFORM_ROWS - 1)).toBe(WAVEFORM_ROWS - 2);
    expect(rowWrittenNext(1)).toBe(0);
  });

  it("gives the newest row after any number of pushes", () => {
    expect(newestRowAfter(1)).toBe(63);
    expect(newestRowAfter(2)).toBe(62);
    expect(newestRowAfter(63)).toBe(1);
  });

  it("wraps after 64 rows", () => {
    expect(newestRowAfter(WAVEFORM_ROWS)).toBe(0);
    expect(newestRowAfter(WAVEFORM_ROWS + 1)).toBe(63);
    expect(newestRowAfter(WAVEFORM_ROWS * 1000 + 5)).toBe(59);
  });

  it("agrees with stepping one push at a time", () => {
    let newest = newestRowAfter(0);
    for (let pushes = 1; pushes <= WAVEFORM_ROWS * 2 + 3; pushes++) {
      newest = rowWrittenNext(newest);
      expect(newest).toBe(newestRowAfter(pushes));
    }
  });

  it("recovers the rows from newest to oldest", () => {
    const pushes = 70;
    const writtenAt = new Map<number, number>();
    let newest = newestRowAfter(0);
    for (let push = 1; push <= pushes; push++) {
      newest = rowWrittenNext(newest);
      writtenAt.set(newest, push);
    }
    const agesInOrder = Array.from({ length: WAVEFORM_ROWS }, (_, age) => writtenAt.get(rowAtAge(newest, age)));
    expect(agesInOrder).toEqual(Array.from({ length: WAVEFORM_ROWS }, (_, age) => pushes - age));
  });

  it("visits every row exactly once from newest to oldest", () => {
    const rows = Array.from({ length: WAVEFORM_ROWS }, (_, age) => rowAtAge(17, age));
    expect(rows[0]).toBe(17);
    expect(new Set(rows).size).toBe(WAVEFORM_ROWS);
    expect(rows[WAVEFORM_ROWS - 1]).toBe(16);
  });
});

describe("newestRowOffset", () => {
  it("points at the centre of the newest row", () => {
    expect(newestRowOffset(0)).toBeCloseTo(0.5 / WAVEFORM_ROWS, 10);
    expect(newestRowOffset(63)).toBeCloseTo(63.5 / WAVEFORM_ROWS, 10);
  });

  it("puts the row of each age at its own centre when the age is added in rows", () => {
    const newest = 60;
    for (let age = 0; age < WAVEFORM_ROWS; age++) {
      const coordinate = (newestRowOffset(newest) + age / WAVEFORM_ROWS) % 1;
      expect(coordinate * WAVEFORM_ROWS - 0.5).toBeCloseTo(rowAtAge(newest, age), 6);
    }
  });

  it("puts the oldest row one row short of a full turn, clear of the seam back to the newest", () => {
    expect(OLDEST_ROW_V).toBe((WAVEFORM_ROWS - 1) / WAVEFORM_ROWS);
  });
});

describe("rowUpdateRange", () => {
  // three.js r187 turns a range back into pixels by dividing by four, whatever the format.
  const pixels = (range: { start: number; count: number }) => ({
    firstPixel: Math.floor(range.start / 4),
    pixelCount: Math.ceil(range.count / 4),
  });

  it("covers exactly one row of pixels", () => {
    expect(pixels(rowUpdateRange(0))).toEqual({ firstPixel: 0, pixelCount: WAVEFORM_SAMPLES });
    expect(pixels(rowUpdateRange(5))).toEqual({ firstPixel: 5 * WAVEFORM_SAMPLES, pixelCount: WAVEFORM_SAMPLES });
  });

  it("stays inside the texture for the last row", () => {
    const { firstPixel, pixelCount } = pixels(rowUpdateRange(WAVEFORM_ROWS - 1));
    expect(firstPixel + pixelCount).toBe(WAVEFORM_SAMPLES * WAVEFORM_ROWS);
  });
});

describe("uploadFor", () => {
  it("uploads everything first, because the texture has never been sent", () => {
    expect(uploadFor({ wholeTexturePending: true, rowsPending: 0 })).toBe("whole");
  });

  it("uploads one row per frame while the texture is being drawn", () => {
    expect(uploadFor({ wholeTexturePending: false, rowsPending: 0 })).toBe("row");
  });

  it("keeps adding rows while fewer than a whole ring went undrawn", () => {
    expect(uploadFor({ wholeTexturePending: false, rowsPending: WAVEFORM_ROWS - 2 })).toBe("row");
  });

  it("falls back to everything once a whole ring of rows is waiting", () => {
    expect(uploadFor({ wholeTexturePending: false, rowsPending: WAVEFORM_ROWS - 1 })).toBe("whole");
    expect(uploadFor({ wholeTexturePending: false, rowsPending: WAVEFORM_ROWS * 3 })).toBe("whole");
  });

  it("stays on everything until that upload has happened", () => {
    expect(uploadFor({ wholeTexturePending: true, rowsPending: 5 })).toBe("whole");
  });
});
