import { describe, expect, it } from "vitest";
import { tiltDrive } from "../src/web/scenes/shardMotion";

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
