import { describe, expect, it } from "vitest";
import { LEVEL_SMOOTHING_SECONDS, smoothLevel, tiltDrive } from "../src/web/scenes/shardMotion";

describe("smoothLevel", () => {
  it("does not move when no time has passed", () => {
    expect(smoothLevel(1, 3, 0)).toBe(1);
  });

  it("closes the same share of the gap in one long frame as in several short ones", () => {
    const oneStep = smoothLevel(1, 2, 0.1);
    let manySteps = 1;
    for (let step = 0; step < 10; step++) manySteps = smoothLevel(manySteps, 2, 0.01);
    expect(manySteps).toBeCloseTo(oneStep, 9);
  });

  it("covers about 63% of the gap in one time constant and never overshoots", () => {
    expect(smoothLevel(1, 2, LEVEL_SMOOTHING_SECONDS)).toBeCloseTo(1 + (1 - Math.exp(-1)), 9);
    expect(smoothLevel(1, 2, 1000)).toBeLessThanOrEqual(2);
    expect(smoothLevel(2, 1, 1000)).toBeGreaterThanOrEqual(1);
  });

  it("treats a negative frame time as no time", () => {
    expect(smoothLevel(1, 2, -1)).toBe(1);
  });
});

describe("tiltDrive", () => {
  it("is zero at average loudness, so panels rest in silence", () => {
    expect(tiltDrive(1)).toBe(0);
  });

  it("leans one way above average and the other way below", () => {
    expect(tiltDrive(1.3)).toBeGreaterThan(0);
    expect(tiltDrive(0.7)).toBeLessThan(0);
    expect(tiltDrive(1.3)).toBeCloseTo(-tiltDrive(0.7), 9);
  });

  it("is capped at one either way, however loud the passage", () => {
    expect(tiltDrive(50)).toBe(1);
    expect(tiltDrive(0)).toBeGreaterThanOrEqual(-1);
    expect(tiltDrive(-50)).toBe(-1);
  });

  it("is zero for a level that is not a number", () => {
    expect(tiltDrive(Number.NaN)).toBe(0);
  });
});
