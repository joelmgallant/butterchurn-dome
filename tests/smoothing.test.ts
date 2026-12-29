import { describe, expect, it } from "vitest";
import { smoothLevel } from "../src/web/scenes/smoothing";

const SECONDS = 0.35;

describe("smoothLevel", () => {
  it("moves part of the way towards the new level", () => {
    const smoothed = smoothLevel(1, 3, 1 / 72, SECONDS);
    expect(smoothed).toBeGreaterThan(1);
    expect(smoothed).toBeLessThan(1.5);
  });

  it("covers the same ground in one long frame as in several short ones", () => {
    const inOneStep = smoothLevel(1, 3, 0.1, SECONDS);
    let inTenSteps = 1;
    for (let step = 0; step < 10; step++) inTenSteps = smoothLevel(inTenSteps, 3, 0.01, SECONDS);
    expect(inTenSteps).toBeCloseTo(inOneStep, 10);
  });

  it("covers about 63% of the gap in one time constant", () => {
    expect(smoothLevel(1, 2, SECONDS, SECONDS)).toBeCloseTo(2 - Math.exp(-1), 9);
    expect(smoothLevel(1, 2, 0.04, 0.04)).toBeCloseTo(2 - Math.exp(-1), 9);
  });

  it("arrives after a long gap and never overshoots", () => {
    expect(smoothLevel(1, 3, 60, SECONDS)).toBeCloseTo(3);
    expect(smoothLevel(1, 3, 60, SECONDS)).toBeLessThanOrEqual(3);
    expect(smoothLevel(3, 0, 60, SECONDS)).toBeGreaterThanOrEqual(0);
  });

  it("stays put when no time has passed, or time is nonsense", () => {
    expect(smoothLevel(1.2, 3, 0, SECONDS)).toBe(1.2);
    expect(smoothLevel(1.2, 3, -1, SECONDS)).toBe(1.2);
    expect(smoothLevel(1.2, 3, Number.NaN, SECONDS)).toBe(1.2);
  });

  it("ignores a level that is not a number, so one bad frame cannot poison the rest", () => {
    expect(smoothLevel(1.2, Number.NaN, 0.01, SECONDS)).toBe(1.2);
    expect(smoothLevel(1.2, Number.POSITIVE_INFINITY, 0.01, SECONDS)).toBe(1.2);
  });
});
