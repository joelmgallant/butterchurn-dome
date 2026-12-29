import { describe, expect, it } from "vitest";
import { seededRandom } from "../src/web/scenes/seededRandom";

function draw(seed: number, count: number): number[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => random());
}

describe("seededRandom", () => {
  it("gives the same sequence for the same seed", () => {
    expect(draw(7, 20)).toEqual(draw(7, 20));
  });

  it("gives a different sequence for another seed", () => {
    expect(draw(7, 20)).not.toEqual(draw(8, 20));
  });

  it("stays in [0, 1) and spreads across the range", () => {
    const values = draw(1, 5000);
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(mean).toBeGreaterThan(0.47);
    expect(mean).toBeLessThan(0.53);
  });
});
