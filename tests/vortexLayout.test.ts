import { describe, expect, it } from "vitest";
import { createVortexLayout } from "../src/web/scenes/vortexLayout";
import {
  BOB_REACH_M,
  INNER_RADIUS_M,
  OUTER_RADIUS_M,
  THICKNESS_M,
  turnsPerWrapFor,
} from "../src/web/scenes/vortexMotion";

const COUNT = 5000;
const SEED = 9;
// The arrays are 32-bit floats, so a value on a limit can round just past it.
const FLOAT_SLACK = 1e-5;

const layout = createVortexLayout({ count: COUNT, seed: SEED });
const pointIndices = Array.from({ length: COUNT }, (_unused, point) => point);
const radiusOf = (point: number) => layout.places[point * 3];
const heightOf = (point: number) => layout.places[point * 3 + 1];
const startTurnOf = (point: number) => layout.places[point * 3 + 2];
const turnsPerWrapOf = (point: number) => layout.orbits[point * 2];
const bobPhaseOf = (point: number) => layout.orbits[point * 2 + 1];

describe("createVortexLayout", () => {
  it("gives a place, an orbit and a frame coordinate per point", () => {
    expect(layout.places).toBeInstanceOf(Float32Array);
    expect(layout.places.length).toBe(COUNT * 3);
    expect(layout.orbits.length).toBe(COUNT * 2);
    expect(layout.frameCoordinates.length).toBe(COUNT * 2);
  });

  it("gives identical arrays for the same seed and different ones for another", () => {
    const again = createVortexLayout({ count: COUNT, seed: SEED });
    expect(again.places).toEqual(layout.places);
    expect(again.orbits).toEqual(layout.orbits);
    expect(again.frameCoordinates).toEqual(layout.frameCoordinates);
    expect(createVortexLayout({ count: COUNT, seed: SEED + 1 }).places).not.toEqual(layout.places);
  });

  it("keeps every point between the inner and outer radius, and uses the whole range", () => {
    const radii = pointIndices.map(radiusOf);
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(INNER_RADIUS_M - FLOAT_SLACK);
    expect(Math.max(...radii)).toBeLessThanOrEqual(OUTER_RADIUS_M + FLOAT_SLACK);
    expect(Math.min(...radii)).toBeLessThan(INNER_RADIUS_M + 0.05);
    expect(Math.max(...radii)).toBeGreaterThan(OUTER_RADIUS_M - 0.05);
  });

  it("keeps every point's resting height where its bob cannot take it out of the disc", () => {
    const limit = THICKNESS_M / 2 - BOB_REACH_M;
    const heights = pointIndices.map(heightOf);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(-limit - FLOAT_SLACK);
    expect(Math.max(...heights)).toBeLessThanOrEqual(limit + FLOAT_SLACK);
    expect(Math.min(...heights)).toBeLessThan(-limit + 0.05);
    expect(Math.max(...heights)).toBeGreaterThan(limit - 0.05);
  });

  it("spreads the points all the way round the viewer", () => {
    for (let quarter = 0; quarter < 4; quarter++) {
      const inQuarter = pointIndices.filter((point) => Math.floor(startTurnOf(point) * 4) === quarter).length;
      expect(inQuarter / COUNT).toBeGreaterThan(0.22);
      expect(inQuarter / COUNT).toBeLessThan(0.28);
    }
  });

  it("gives each point the whole number of turns its radius calls for", () => {
    for (const point of pointIndices) {
      expect(Number.isInteger(turnsPerWrapOf(point))).toBe(true);
      // The radius was rounded to 32 bits after the turns were worked out, so allow one step.
      expect(Math.abs(turnsPerWrapOf(point) - turnsPerWrapFor(radiusOf(point)))).toBeLessThanOrEqual(1);
    }
  });

  it("keeps phases and frame coordinates within 0..1", () => {
    for (const point of pointIndices) {
      expect(startTurnOf(point)).toBeGreaterThanOrEqual(0);
      expect(startTurnOf(point)).toBeLessThan(1);
      expect(bobPhaseOf(point)).toBeGreaterThanOrEqual(0);
      expect(bobPhaseOf(point)).toBeLessThan(1);
    }
    for (const coordinate of layout.frameCoordinates) {
      expect(coordinate).toBeGreaterThanOrEqual(0);
      expect(coordinate).toBeLessThanOrEqual(1);
    }
  });

  it("makes an empty layout for no points", () => {
    expect(createVortexLayout({ count: 0, seed: SEED }).places.length).toBe(0);
  });
});
