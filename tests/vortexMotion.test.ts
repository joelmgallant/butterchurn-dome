import { describe, expect, it } from "vitest";
import {
  BOB_REACH_M,
  INNER_RADIUS_M,
  INNER_TURN_SECONDS,
  OUTER_RADIUS_M,
  THICKNESS_M,
  TIME_WRAP_SECONDS,
  turnsPerWrapFor,
  vortexPoint,
  vortexWiden,
  wrapShare,
  type VortexOrbit,
} from "../src/web/scenes/vortexMotion";

const AVERAGE_BASS = 1;

function orbitAt(radius: number, overrides: Partial<VortexOrbit> = {}): VortexOrbit {
  return { radius, height: 0, startTurn: 0, turnsPerWrap: turnsPerWrapFor(radius), bobPhase: 0, ...overrides };
}

const distanceFromAxis = ([x, , z]: readonly number[]) => Math.hypot(x, z);
const turnOf = ([x, , z]: readonly number[]) => Math.atan2(z, x) / (2 * Math.PI);

describe("turnsPerWrapFor", () => {
  it("is a whole number, so the clock handed to the shader can start again without a jump", () => {
    for (const radius of [INNER_RADIUS_M, 1.3, 2.71, OUTER_RADIUS_M]) {
      expect(Number.isInteger(turnsPerWrapFor(radius))).toBe(true);
    }
  });

  it("takes the innermost points round in the time named for them", () => {
    expect(turnsPerWrapFor(INNER_RADIUS_M)).toBe(Math.round(TIME_WRAP_SECONDS / INNER_TURN_SECONDS));
  });

  it("falls with radius: inner points turn faster than outer ones", () => {
    expect(turnsPerWrapFor(INNER_RADIUS_M)).toBeGreaterThan(turnsPerWrapFor(2));
    expect(turnsPerWrapFor(2)).toBeGreaterThan(turnsPerWrapFor(OUTER_RADIUS_M));
    expect(turnsPerWrapFor(OUTER_RADIUS_M)).toBeGreaterThanOrEqual(1);
  });
});

describe("vortexPoint", () => {
  it("starts at its radius, on its starting bearing", () => {
    const [x, y, z] = vortexPoint(orbitAt(2, { startTurn: 0.25 }), 0, AVERAGE_BASS);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0);
    expect(z).toBeCloseTo(2);
  });

  it("keeps its radius at average bass, all the way round", () => {
    const orbit = orbitAt(1.7, { startTurn: 0.4, bobPhase: 0.2 });
    for (let seconds = 0; seconds < 120; seconds += 0.37) {
      expect(distanceFromAxis(vortexPoint(orbit, seconds, AVERAGE_BASS))).toBeCloseTo(1.7, 9);
    }
  });

  it("turns about the vertical axis at a steady rate", () => {
    const orbit = orbitAt(INNER_RADIUS_M);
    const quarterTurn = INNER_TURN_SECONDS / 4;
    expect(turnOf(vortexPoint(orbit, quarterTurn, AVERAGE_BASS))).toBeCloseTo(0.25);
    const [x, , z] = vortexPoint(orbit, INNER_TURN_SECONDS, AVERAGE_BASS);
    expect(x).toBeCloseTo(INNER_RADIUS_M);
    expect(z).toBeCloseTo(0);
  });

  it("carries inner points through more angle each second than outer ones", () => {
    const angleInOneSecond = (radius: number) => turnOf(vortexPoint(orbitAt(radius), 1, AVERAGE_BASS));
    expect(angleInOneSecond(INNER_RADIUS_M)).toBeGreaterThan(angleInOneSecond(2));
    expect(angleInOneSecond(2)).toBeGreaterThan(angleInOneSecond(OUTER_RADIUS_M));
    expect(angleInOneSecond(OUTER_RADIUS_M)).toBeGreaterThan(0);
  });

  it("bobs slowly up and down by a little, and never leaves the disc", () => {
    const highest = THICKNESS_M / 2 - BOB_REACH_M;
    for (const height of [-highest, 0, highest]) {
      const heights = Array.from({ length: 400 }, (_unused, step) =>
        vortexPoint(orbitAt(2, { height, bobPhase: 0.13 }), step * 0.1, AVERAGE_BASS)[1],
      );
      expect(Math.max(...heights)).toBeLessThanOrEqual(THICKNESS_M / 2 + 1e-9);
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(-THICKNESS_M / 2 - 1e-9);
      expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(BOB_REACH_M);
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2 * BOB_REACH_M + 1e-9);
    }
  });

  it("gives points with different bob phases different heights at the same moment", () => {
    const first = vortexPoint(orbitAt(2, { bobPhase: 0 }), 3, AVERAGE_BASS)[1];
    const second = vortexPoint(orbitAt(2, { bobPhase: 0.25 }), 3, AVERAGE_BASS)[1];
    expect(first).not.toBeCloseTo(second);
  });

  it("is in the same place before and after the shader's clock starts again", () => {
    const orbit = orbitAt(1.3, { startTurn: 0.6, bobPhase: 0.7 });
    const before = vortexPoint(orbit, 5, AVERAGE_BASS);
    const after = vortexPoint(orbit, TIME_WRAP_SECONDS + 5, AVERAGE_BASS);
    after.forEach((coordinate, axis) => expect(coordinate).toBeCloseTo(before[axis], 6));
    expect(wrapShare(TIME_WRAP_SECONDS + 5)).toBeCloseTo(5 / TIME_WRAP_SECONDS, 9);
    expect(wrapShare(TIME_WRAP_SECONDS - 0.001)).toBeLessThan(1);
  });

  it("widens with bass, moving a point out along its own bearing", () => {
    const orbit = orbitAt(2, { startTurn: 0.1 });
    const resting = vortexPoint(orbit, 2, AVERAGE_BASS);
    const loud = vortexPoint(orbit, 2, 3);
    expect(distanceFromAxis(loud)).toBeGreaterThan(distanceFromAxis(resting));
    expect(turnOf(loud)).toBeCloseTo(turnOf(resting));
    expect(loud[1]).toBeCloseTo(resting[1]);
  });
});

describe("vortexWiden", () => {
  it("is 1 at average bass", () => {
    expect(vortexWiden(AVERAGE_BASS)).toBe(1);
  });

  it("widens only slightly, however loud or quiet, so the disc never closes on the viewer", () => {
    expect(vortexWiden(1000)).toBeGreaterThan(1);
    expect(vortexWiden(1000)).toBeLessThanOrEqual(1.15);
    expect(vortexWiden(0)).toBeLessThan(1);
    expect(vortexWiden(-1000)).toBeGreaterThanOrEqual(0.9);
    expect(INNER_RADIUS_M * vortexWiden(-1000)).toBeGreaterThan(0.7);
  });

  it("holds its resting width for a bass level that is not a number", () => {
    expect(vortexWiden(Number.NaN)).toBe(1);
  });
});
