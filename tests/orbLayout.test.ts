import { describe, expect, it } from "vitest";
import { createOrbLayout, type OrbLayoutOptions } from "../src/web/scenes/orbLayout";

const OPTIONS: OrbLayoutOptions = { count: 3000, tilesAcross: 4, tilesDown: 2, seed: 7 };
// Directions are stored as 32-bit floats, so a length can round a hair off 1.
const FLOAT_SLACK = 1e-5;

describe("createOrbLayout", () => {
  it("gives three direction numbers and two frame coordinates per point", () => {
    const layout = createOrbLayout(OPTIONS);
    expect(layout.directions).toBeInstanceOf(Float32Array);
    expect(layout.frameCoordinates).toBeInstanceOf(Float32Array);
    expect(layout.directions.length).toBe(OPTIONS.count * 3);
    expect(layout.frameCoordinates.length).toBe(OPTIONS.count * 2);
  });

  it("puts every point on the unit sphere", () => {
    const { directions } = createOrbLayout(OPTIONS);
    for (let point = 0; point < OPTIONS.count; point++) {
      const length = Math.hypot(directions[point * 3], directions[point * 3 + 1], directions[point * 3 + 2]);
      expect(Math.abs(length - 1)).toBeLessThan(FLOAT_SLACK);
    }
  });

  it("gives identical arrays for the same seed and different ones for another", () => {
    const first = createOrbLayout(OPTIONS);
    const second = createOrbLayout(OPTIONS);
    expect(first.directions).toEqual(second.directions);
    expect(first.frameCoordinates).toEqual(second.frameCoordinates);
    expect(createOrbLayout({ ...OPTIONS, seed: OPTIONS.seed + 1 }).directions).not.toEqual(first.directions);
  });

  it("keeps every frame coordinate inside the frame", () => {
    const { frameCoordinates } = createOrbLayout(OPTIONS);
    for (const coordinate of frameCoordinates) {
      expect(coordinate).toBeGreaterThanOrEqual(0);
      expect(coordinate).toBeLessThanOrEqual(1);
    }
  });

  it("covers the whole sphere, with no half or cap left thin", () => {
    const { directions } = createOrbLayout(OPTIONS);
    const heights = Array.from({ length: OPTIONS.count }, (_unused, point) => directions[point * 3 + 1]);
    const inTopHalf = heights.filter((height) => height > 0).length;
    const inTopCap = heights.filter((height) => height > 0.8).length;
    // Uniform over a sphere is uniform in height: half the points above the middle, a tenth above 0.8.
    expect(inTopHalf / OPTIONS.count).toBeGreaterThan(0.45);
    expect(inTopHalf / OPTIONS.count).toBeLessThan(0.55);
    expect(inTopCap / OPTIONS.count).toBeGreaterThan(0.07);
    expect(inTopCap / OPTIONS.count).toBeLessThan(0.13);
  });

  it("makes an empty layout for no points", () => {
    expect(createOrbLayout({ ...OPTIONS, count: 0 }).directions.length).toBe(0);
  });
});
