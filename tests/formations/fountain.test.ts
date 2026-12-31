import { describe, expect, it } from "vitest";
import {
  CONE_HALF_ANGLE_RADIANS,
  FADE_SHARE,
  FOUNTAIN_DISTANCE_M,
  FOUNTAIN_GLSL,
  GRAVITY_M_S2,
  MAX_PEAK_M,
  MIN_PEAK_M,
  fountainAge,
  fountainFade,
  fountainLaunch,
  fountainPosition,
  loopSecondsFor,
  verticalSpeedFor,
  wrappableLoopSeconds,
} from "../../src/web/scenes/formations/fountain";
import { createSwarmSeeds, seedsOfPoint, type PointSeeds } from "../../src/web/scenes/formations/seeds";
import { TIME_WRAP_SECONDS, wrappedClock } from "../../src/web/scenes/formations/shared";
import { MAX_PULSE_SCALE } from "../../src/web/scenes/particlePulse";
import { AVERAGE_AUDIO } from "../../src/web/scenes/swarmMotion";

const COUNT = 2000;
const SEEDS = createSwarmSeeds({ count: COUNT, tilesAcross: 4, tilesDown: 2, seed: 5 });
const points = Array.from({ length: COUNT }, (_unused, point) => seedsOfPoint(SEEDS, point));
/** A point launched as its loop starts, so the clock is its age. */
const POINT: PointSeeds = { ...points[0], phase: 0 };
const LOOP = fountainLaunch(POINT).loopSeconds;
const [OUT_X, UP, OUT_Z] = fountainLaunch(POINT).velocity;
const bass = (level: number) => ({ ...AVERAGE_AUDIO, bass: level });
const at = (age: number, level = 1) => fountainPosition(POINT, age, bass(level));

describe("loop length", () => {
  it("is the time a point launched at that speed takes to come back down", () => {
    expect(loopSecondsFor(GRAVITY_M_S2)).toBeCloseTo(2);
    expect(verticalSpeedFor(loopSecondsFor(3))).toBeCloseTo(3);
  });

  it("is nudged to fit the time wrap a whole number of times, and only slightly", () => {
    for (const wanted of [0.9, 1.234, 1.7]) {
      const loop = wrappableLoopSeconds(wanted);
      expect(TIME_WRAP_SECONDS / loop).toBeCloseTo(Math.round(TIME_WRAP_SECONDS / loop), 9);
      expect(Math.abs(loop - wanted) / wanted).toBeLessThan(0.002);
    }
  });
});

describe("fountainLaunch", () => {
  const launches = points.map(fountainLaunch);

  it("launches every point upwards inside the cone, and uses the whole cone all the way round", () => {
    const tilts = launches.map(({ velocity: [x, up, z] }) => Math.atan2(Math.hypot(x, z), up));
    expect(Math.max(...tilts)).toBeLessThanOrEqual(CONE_HALF_ANGLE_RADIANS + 1e-9);
    expect(Math.max(...tilts)).toBeGreaterThan(CONE_HALF_ANGLE_RADIANS * 0.95);
    const perQuarter = [0, 0, 0, 0];
    for (const { velocity: [x, , z] } of launches) perQuarter[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)] += 1;
    for (const inQuarter of perQuarter) expect(inQuarter).toBeGreaterThan((COUNT / 4) * 0.8);
  });

  it("gives each point the loop its launch speed needs to land exactly as the loop ends", () => {
    for (const { velocity, loopSeconds } of launches.slice(0, 200)) {
      expect(loopSecondsFor(velocity[1])).toBeCloseTo(loopSeconds, 9);
    }
  });

  it("uses only loop lengths that fit the time wrap a whole number of times", () => {
    for (const { loopSeconds } of launches.slice(0, 200)) {
      expect(TIME_WRAP_SECONDS / loopSeconds).toBeCloseTo(Math.round(TIME_WRAP_SECONDS / loopSeconds), 9);
    }
  });

  it("sends points to peak heights across the range it is given", () => {
    const peaks = launches.map(({ velocity }) => (velocity[1] * velocity[1]) / (2 * GRAVITY_M_S2));
    expect(Math.min(...peaks)).toBeGreaterThan(MIN_PEAK_M * 0.99);
    expect(Math.min(...peaks)).toBeLessThan(MIN_PEAK_M + 0.05);
    expect(Math.max(...peaks)).toBeLessThan(MAX_PEAK_M * 1.01);
    expect(Math.max(...peaks)).toBeGreaterThan(MAX_PEAK_M - 0.05);
  });
});

describe("fountainAge", () => {
  it("runs from 0 to the loop length and starts again", () => {
    expect(fountainAge(0, LOOP, 0)).toBe(0);
    expect(fountainAge(LOOP * 0.25, LOOP, 0)).toBeCloseTo(LOOP * 0.25);
    expect(fountainAge(LOOP * 3.25, LOOP, 0)).toBeCloseTo(LOOP * 0.25);
  });

  it("is offset by the point's phase, so the points are not all launched together", () => {
    expect(fountainAge(0, LOOP, 0.5)).toBeCloseTo(LOOP * 0.5);
    expect(fountainAge(LOOP * 0.75, LOOP, 0.5)).toBeCloseTo(LOOP * 0.25);
  });

  it("is the same before and after the clock handed to the shader wraps", () => {
    const justBefore = TIME_WRAP_SECONDS - 0.01;
    const justAfter = TIME_WRAP_SECONDS + 0.01;
    expect(fountainAge(wrappedClock(justBefore), LOOP, 0.3)).toBeCloseTo(fountainAge(justBefore, LOOP, 0.3), 6);
    expect(fountainAge(wrappedClock(justAfter), LOOP, 0.3)).toBeCloseTo(fountainAge(justAfter, LOOP, 0.3), 6);
    expect(fountainAge(wrappedClock(7 * TIME_WRAP_SECONDS + 5), LOOP, 0.3)).toBeCloseTo(fountainAge(5, LOOP, 0.3), 6);
  });
});

describe("fountainPosition", () => {
  it("is at the base, on the floor 2 m ahead, at the start of its loop", () => {
    expect(at(0).x).toBeCloseTo(0, 12);
    expect(at(0).y).toBeCloseTo(0, 12);
    expect(at(0).z).toBeCloseTo(-FOUNTAIN_DISTANCE_M, 12);
    expect(FOUNTAIN_DISTANCE_M).toBe(2);
  });

  it("is back at floor height when the loop ends, and never below the floor", () => {
    expect(at(LOOP - 1e-9).y).toBeCloseTo(0, 6);
    for (let step = 0; step <= 1000; step++) expect(at((LOOP * step) / 1000).y).toBeGreaterThanOrEqual(0);
  });

  it("peaks half way through the loop at the height its launch speed gives", () => {
    const peak = at(LOOP / 2).y;
    expect(peak).toBeCloseTo((UP * UP) / (2 * GRAVITY_M_S2));
    expect(at(LOOP * 0.4).y).toBeLessThan(peak);
    expect(at(LOOP * 0.6).y).toBeLessThan(peak);
  });

  it("drifts outwards steadily along its launch direction", () => {
    expect(at(LOOP / 2).x).toBeCloseTo((OUT_X * LOOP) / 2);
    expect(at(LOOP / 2).z + FOUNTAIN_DISTANCE_M).toBeCloseTo((OUT_Z * LOOP) / 2);
  });

  it("flies higher with more bass, and still lands when the loop ends", () => {
    expect(at(LOOP / 2, 2).y).toBeGreaterThan(at(LOOP / 2, 1).y);
    expect(at(LOOP / 2, 0.2).y).toBeLessThan(at(LOOP / 2, 1).y);
    expect(at(LOOP - 1e-9, 2).y).toBeCloseTo(0, 6);
  });

  it("is bounded however loud the bass", () => {
    expect(at(LOOP / 2, 1000).y).toBeCloseTo(at(LOOP / 2).y * MAX_PULSE_SCALE);
  });

  it("carries the fade for its moment in the loop as its brightness", () => {
    expect(at(LOOP / 2).brightness).toBe(1);
    expect(at(LOOP * 0.95).brightness).toBeCloseTo(0.5);
  });

  it("is in the same place before and after the shader's clock starts again", () => {
    const before = fountainPosition(points[7], 5, AVERAGE_AUDIO);
    const after = fountainPosition(points[7], TIME_WRAP_SECONDS + 5, AVERAGE_AUDIO);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    expect(after.brightness).toBeCloseTo(before.brightness, 6);
  });

  it("spreads the points through their loops, so the fountain is a steady stream and not a pulse", () => {
    const rising = points.filter((seeds) => {
      const { loopSeconds } = fountainLaunch(seeds);
      return fountainAge(0, loopSeconds, seeds.phase) < loopSeconds / 2;
    }).length;
    expect(rising).toBeGreaterThan(COUNT * 0.45);
    expect(rising).toBeLessThan(COUNT * 0.55);
  });
});

describe("fountainFade", () => {
  it("is full for most of the loop", () => {
    expect(fountainFade(0, LOOP)).toBe(1);
    expect(fountainFade(LOOP / 2, LOOP)).toBe(1);
    expect(fountainFade(LOOP * (1 - FADE_SHARE), LOOP)).toBeCloseTo(1);
  });

  it("falls to nothing over the last tenth, so the jump back to the base is not seen", () => {
    expect(FADE_SHARE).toBeCloseTo(0.1);
    expect(fountainFade(LOOP * 0.95, LOOP)).toBeCloseTo(0.5);
    expect(fountainFade(LOOP, LOOP)).toBe(0);
  });
});

describe("the shader chunk", () => {
  it("declares the function the swarm shader calls", () => {
    expect(FOUNTAIN_GLSL).toContain("vec4 fountainFormation(PointSeeds seeds, float clock)");
  });
});
