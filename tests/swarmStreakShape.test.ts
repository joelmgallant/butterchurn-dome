import { describe, expect, it } from "vitest";
import { streakDimming, streakShape } from "../src/web/scenes/swarmStreaks";

// How a streak is drawn once the vertex shader has decided on it; tests/swarmStreaks.test.ts
// covers how it is decided.

describe("streakShape", () => {
  const ALONG_X = { x: 1, y: 0 };
  /** The middle of the point's square is (0.5, 0.5); this is a spot offset from it, in squares. */
  const spot = (acrossRight: number, up: number) => ({ x: 0.5 + acrossRight, y: 0.5 - up });

  it("is the round dot's own measure when the point is not stretched: distance from the middle", () => {
    expect(streakShape(spot(0, 0), ALONG_X, 1)).toBe(0);
    expect(streakShape(spot(0.5, 0), ALONG_X, 1)).toBeCloseTo(1);
    expect(streakShape(spot(0, 0.25), ALONG_X, 1)).toBeCloseTo(0.5);
    expect(streakShape(spot(0.3, 0.4), { x: 0.6, y: 0.8 }, 1)).toBeCloseTo(1);
  });

  it("is zero all along the middle line of a streak, and rounds off at its ends", () => {
    // Stretched three times, the square is three dots wide: the line runs one dot either side.
    expect(streakShape(spot(0.2, 0), ALONG_X, 3)).toBe(0);
    expect(streakShape(spot(-0.3, 0), ALONG_X, 3)).toBe(0);
    expect(streakShape(spot(0.5, 0), ALONG_X, 3)).toBeCloseTo(1);
  });

  it("is as wide across as the dot it was stretched from", () => {
    expect(streakShape(spot(0, 0.5 / 3), ALONG_X, 3)).toBeCloseTo(1);
    expect(streakShape(spot(0.2, 0.5 / 3), ALONG_X, 3)).toBeCloseTo(1);
    expect(streakShape(spot(0, 0.4), ALONG_X, 3)).toBeGreaterThan(1);
  });

  it("lies along the direction of travel, with up the screen as up", () => {
    const upwards = { x: 0, y: 1 };
    expect(streakShape(spot(0, 0.3), upwards, 3)).toBe(0);
    expect(streakShape(spot(0.3, 0), upwards, 3)).toBeGreaterThan(1);
  });
});

describe("streakDimming", () => {
  it("leaves a round dot at full brightness", () => {
    expect(streakDimming(1)).toBe(1);
  });

  it("dims a streak by how much more of the picture it covers, so it adds no more light than the dot", () => {
    const capsuleOverDisc = (stretch: number) => (Math.PI + 4 * (stretch - 1)) / Math.PI;
    for (const stretch of [1.5, 2, 5]) expect(streakDimming(stretch)).toBeCloseTo(1 / capsuleOverDisc(stretch));
    expect(streakDimming(3)).toBeLessThan(streakDimming(2));
  });
});
