import { describe, expect, it } from "vitest";
import {
  RAIN_FADE_SHARE,
  RAIN_GLSL,
  RAIN_HANG_SECONDS,
  RAIN_HEIGHT_M,
  RAIN_INNER_RADIUS_M,
  RAIN_MAX_FALL_SECONDS,
  RAIN_MAX_HELD_SECONDS,
  RAIN_MIN_FALL_SECONDS,
  RAIN_RADIUS_M,
  advanceRainHold,
  fallsPerWrap,
  rainBrightness,
  rainFall,
  rainPosition,
} from "../../src/web/scenes/formations/rain";
import { createSwarmSeeds, seedsOfPoint, type PointSeeds } from "../../src/web/scenes/formations/seeds";
import { RESTING_EXTRAS, TIME_WRAP_SECONDS } from "../../src/web/scenes/formations/shared";
import { AVERAGE_AUDIO } from "../../src/web/scenes/swarmMotion";

const COUNT = 3000;
const FRAME = 1 / 90;
const SEEDS = createSwarmSeeds({ count: COUNT, tilesAcross: 4, tilesDown: 2, seed: 19 });
const points = Array.from({ length: COUNT }, (_unused, point) => seedsOfPoint(SEEDS, point));
const POINT: PointSeeds = { ...points[0], phase: 0 };
const FALL_SECONDS = TIME_WRAP_SECONDS / fallsPerWrap(POINT);
const at = (clock: number, heldSeconds = 0) => rainPosition(POINT, clock, AVERAGE_AUDIO, { ...RESTING_EXTRAS, heldSeconds });

describe("rainPosition", () => {
  it("fills a column 4 m across and 3 m tall round the viewer, and stays out of their face", () => {
    expect(RAIN_RADIUS_M * 2).toBe(4);
    expect(RAIN_HEIGHT_M).toBe(3);
    const placed = points.map((seeds) => rainPosition(seeds, 7, AVERAGE_AUDIO));
    const radii = placed.map(({ x, z }) => Math.hypot(x, z));
    const heights = placed.map(({ y }) => y);
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(RAIN_INNER_RADIUS_M - 1e-9);
    expect(Math.max(...radii)).toBeLessThanOrEqual(RAIN_RADIUS_M + 1e-9);
    expect(Math.max(...radii)).toBeGreaterThan(RAIN_RADIUS_M * 0.98);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...heights)).toBeLessThanOrEqual(RAIN_HEIGHT_M);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(RAIN_HEIGHT_M * 0.95);
  });

  it("spreads its columns evenly over the floor, not crowded round the viewer", () => {
    const radii = points.map((seeds) => Math.hypot(rainPosition(seeds, 0, AVERAGE_AUDIO).x, rainPosition(seeds, 0, AVERAGE_AUDIO).z));
    const innerHalfOfArea = Math.sqrt((RAIN_INNER_RADIUS_M ** 2 + RAIN_RADIUS_M ** 2) / 2);
    const inside = radii.filter((radius) => radius < innerHalfOfArea).length;
    expect(inside).toBeGreaterThan(COUNT * 0.45);
    expect(inside).toBeLessThan(COUNT * 0.55);
  });

  it("keeps a point in its column: it only ever moves up and down", () => {
    const start = at(0);
    for (let clock = 0; clock < 2 * FALL_SECONDS; clock += 0.17) {
      expect(at(clock).x).toBe(start.x);
      expect(at(clock).z).toBe(start.z);
    }
  });

  it("falls at a steady pace from the top of the column to the floor", () => {
    expect(at(0).y).toBeCloseTo(RAIN_HEIGHT_M);
    expect(at(FALL_SECONDS / 2).y).toBeCloseTo(RAIN_HEIGHT_M / 2);
    expect(at(FALL_SECONDS * 0.999).y).toBeLessThan(0.01);
    expect(at(1).y - at(2).y).toBeCloseTo(RAIN_HEIGHT_M / FALL_SECONDS);
  });

  it("is dark at both ends of its fall, and fully lit in between", () => {
    expect(at(0).brightness).toBe(0);
    expect(at(FALL_SECONDS * 0.9999).brightness).toBeLessThan(0.001);
    expect(at(FALL_SECONDS / 2).brightness).toBe(1);
    expect(rainBrightness(RAIN_FADE_SHARE)).toBe(1);
    expect(rainBrightness(1 - RAIN_FADE_SHARE)).toBe(1);
    expect(rainBrightness(RAIN_FADE_SHARE / 2)).toBeCloseTo(0.5);
  });

  it("never shows a point snapping from the floor back to the top", () => {
    // Stepped a frame at a time through three and a half falls: any frame on which the point moves up
    // by more than a frame of falling is the snap, and the point must be dark either side of it.
    let previous = at(0);
    let snaps = 0;
    for (let frame = 1; frame < (3.5 * FALL_SECONDS) / FRAME; frame++) {
      const now = at(frame * FRAME);
      if (now.y > previous.y) {
        snaps += 1;
        expect(previous.brightness).toBeLessThan(0.01);
        expect(now.brightness).toBeLessThan(0.01);
      }
      previous = now;
    }
    expect(snaps).toBe(3);
  });

  it("gives points different speeds and starts, so the rain is steady and not in sheets", () => {
    expect(fallsPerWrap({ ...POINT, lane: 0 })).toBe(TIME_WRAP_SECONDS / RAIN_MIN_FALL_SECONDS);
    expect(fallsPerWrap({ ...POINT, lane: 1 })).toBe(TIME_WRAP_SECONDS / RAIN_MAX_FALL_SECONDS);
    for (const seeds of points.slice(0, 100)) expect(Number.isInteger(fallsPerWrap(seeds))).toBe(true);
    const upperHalf = points.filter((seeds) => rainFall(seeds, 3, 0) < 0.5).length;
    expect(upperHalf).toBeGreaterThan(COUNT * 0.45);
    expect(upperHalf).toBeLessThan(COUNT * 0.55);
  });

  it("hangs while its clock is held back: a point is where it was that long ago", () => {
    expect(at(2, 0.3)).toEqual(at(1.7));
    expect(rainFall(POINT, 0.1, 0.3)).toBeGreaterThan(0.9);
  });
});

describe("advanceRainHold", () => {
  it("holds the rain's clock still for a moment after a beat", () => {
    let held = 0;
    for (let frame = 0; frame < 9; frame++) held = advanceRainHold(held, frame * FRAME, FRAME);
    expect(held).toBeCloseTo(9 * FRAME);
    expect(RAIN_HANG_SECONDS).toBeGreaterThan(9 * FRAME);
  });

  it("lets the rain catch up afterwards, and then leaves it alone", () => {
    expect(advanceRainHold(0.1, RAIN_HANG_SECONDS + 0.01, FRAME)).toBeLessThan(0.1);
    let held = 0.1;
    for (let frame = 0; frame < 90; frame++) held = advanceRainHold(held, 1 + frame * FRAME, FRAME);
    expect(held).toBe(0);
  });

  it("never changes faster than time passes, so the rain neither jumps nor runs backwards", () => {
    for (const sinceBeat of [0, 0.05, 0.2, 5]) {
      for (const held of [0, 0.1, RAIN_MAX_HELD_SECONDS]) {
        expect(Math.abs(advanceRainHold(held, sinceBeat, FRAME) - held)).toBeLessThanOrEqual(FRAME + 1e-12);
      }
    }
  });

  it("is bounded however fast the beats come, and never negative", () => {
    let held = 0;
    for (let frame = 0; frame < 9000; frame++) held = advanceRainHold(held, 0, FRAME);
    expect(held).toBe(RAIN_MAX_HELD_SECONDS);
    expect(advanceRainHold(0, 5, FRAME)).toBe(0);
  });

  it("is left alone by a frame with no usable time", () => {
    expect(advanceRainHold(0.2, 0, Number.NaN)).toBe(0.2);
  });
});

describe("the shader chunk", () => {
  it("declares the function the swarm shader calls", () => {
    expect(RAIN_GLSL).toContain("vec4 rainFormation(PointSeeds seeds, float clock)");
  });
});
