import { describe, expect, it } from "vitest";
import {
  CONE_HALF_ANGLE_RADIANS,
  MAX_PEAK_M,
  MIN_PEAK_M,
  createFountainLayout,
} from "../src/web/scenes/fountainLayout";
import { GRAVITY_M_S2, TIME_WRAP_SECONDS } from "../src/web/scenes/fountainMotion";

const COUNT = 4000;
const SEED = 3;
// The arrays are 32-bit floats, and loop lengths are nudged to fit the time wrap.
const SLACK = 0.01;

const layout = createFountainLayout({ count: COUNT, seed: SEED });
const pointIndices = Array.from({ length: COUNT }, (_unused, point) => point);
const velocityOf = (point: number) => layout.velocities.subarray(point * 3, point * 3 + 3);
const loopOf = (point: number) => layout.timings[point * 2];
const phaseOf = (point: number) => layout.timings[point * 2 + 1];

describe("createFountainLayout", () => {
  it("gives a velocity, a loop length with a phase, and a frame coordinate per point", () => {
    expect(layout.velocities).toBeInstanceOf(Float32Array);
    expect(layout.velocities.length).toBe(COUNT * 3);
    expect(layout.timings.length).toBe(COUNT * 2);
    expect(layout.frameCoordinates.length).toBe(COUNT * 2);
  });

  it("gives identical arrays for the same seed and different ones for another", () => {
    const again = createFountainLayout({ count: COUNT, seed: SEED });
    expect(again.velocities).toEqual(layout.velocities);
    expect(again.timings).toEqual(layout.timings);
    expect(again.frameCoordinates).toEqual(layout.frameCoordinates);
    expect(createFountainLayout({ count: COUNT, seed: SEED + 1 }).velocities).not.toEqual(layout.velocities);
  });

  it("launches every point upwards inside the cone", () => {
    for (const point of pointIndices) {
      const [x, y, z] = velocityOf(point);
      expect(y).toBeGreaterThan(0);
      expect(Math.atan2(Math.hypot(x, z), y)).toBeLessThanOrEqual(CONE_HALF_ANGLE_RADIANS + 1e-4);
    }
  });

  it("uses the whole cone, all the way round", () => {
    const tilts = pointIndices.map((point) => {
      const [x, y, z] = velocityOf(point);
      return Math.atan2(Math.hypot(x, z), y);
    });
    expect(Math.max(...tilts)).toBeGreaterThan(CONE_HALF_ANGLE_RADIANS * 0.95);
    const eastward = pointIndices.filter((point) => velocityOf(point)[0] > 0).length;
    const southward = pointIndices.filter((point) => velocityOf(point)[2] > 0).length;
    expect(eastward / COUNT).toBeGreaterThan(0.45);
    expect(eastward / COUNT).toBeLessThan(0.55);
    expect(southward / COUNT).toBeGreaterThan(0.45);
    expect(southward / COUNT).toBeLessThan(0.55);
  });

  it("gives each point the loop its launch speed needs to land exactly as the loop ends", () => {
    for (const point of pointIndices) {
      expect(loopOf(point)).toBeCloseTo((2 * velocityOf(point)[1]) / GRAVITY_M_S2, 4);
    }
  });

  it("uses only loop lengths that fit the time wrap a whole number of times", () => {
    for (const point of pointIndices) {
      const loopsPerWrap = TIME_WRAP_SECONDS / loopOf(point);
      expect(Math.abs(loopsPerWrap - Math.round(loopsPerWrap))).toBeLessThan(1e-3);
    }
  });

  it("sends points to peak heights across the range it is given", () => {
    const peaks = pointIndices.map((point) => velocityOf(point)[1] ** 2 / (2 * GRAVITY_M_S2));
    expect(Math.min(...peaks)).toBeGreaterThanOrEqual(MIN_PEAK_M - SLACK);
    expect(Math.min(...peaks)).toBeLessThan(MIN_PEAK_M + 0.05);
    expect(Math.max(...peaks)).toBeLessThanOrEqual(MAX_PEAK_M + SLACK);
    expect(Math.max(...peaks)).toBeGreaterThan(MAX_PEAK_M - 0.05);
  });

  it("spreads the phases over the whole loop, so the fountain is a steady stream and not a pulse", () => {
    const phases = pointIndices.map(phaseOf);
    expect(Math.min(...phases)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...phases)).toBeLessThan(1);
    for (let tenth = 0; tenth < 10; tenth++) {
      const inTenth = phases.filter((phase) => Math.floor(phase * 10) === tenth).length;
      expect(inTenth / COUNT).toBeGreaterThan(0.07);
      expect(inTenth / COUNT).toBeLessThan(0.13);
    }
  });

  it("keeps every frame coordinate inside the frame", () => {
    for (const coordinate of layout.frameCoordinates) {
      expect(coordinate).toBeGreaterThanOrEqual(0);
      expect(coordinate).toBeLessThanOrEqual(1);
    }
  });

  it("makes an empty layout for no points", () => {
    expect(createFountainLayout({ count: 0, seed: SEED }).velocities.length).toBe(0);
  });
});
