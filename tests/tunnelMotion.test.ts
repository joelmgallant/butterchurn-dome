import { describe, expect, it } from "vitest";
import { TUNNEL_SPEEDS } from "../src/web/scenes/types";
import {
  FAST_METRES_PER_SECOND,
  MAX_SPEED_FACTOR,
  SLOW_METRES_PER_SECOND,
  advanceScroll,
  smoothedLevel,
  tunnelSpeed,
} from "../src/web/scenes/tunnelMotion";

describe("tunnelSpeed", () => {
  it("is exactly zero when still, whatever the bass", () => {
    for (const bass of [0, 0.5, 1, 5, 100, Number.NaN, Number.POSITIVE_INFINITY, -3]) {
      expect(tunnelSpeed("still", bass)).toBe(0);
    }
  });

  it("is the base speed at average loudness", () => {
    expect(tunnelSpeed("slow", 1)).toBeCloseTo(SLOW_METRES_PER_SECOND);
    expect(tunnelSpeed("fast", 1)).toBeCloseTo(FAST_METRES_PER_SECOND);
  });

  it("is gentle when slow and clearly faster when fast", () => {
    expect(SLOW_METRES_PER_SECOND).toBeGreaterThanOrEqual(0.5);
    expect(SLOW_METRES_PER_SECOND).toBeLessThanOrEqual(1.5);
    expect(FAST_METRES_PER_SECOND).toBeGreaterThanOrEqual(2 * SLOW_METRES_PER_SECOND);
  });

  it("speeds up with bass", () => {
    expect(tunnelSpeed("slow", 1.5)).toBeGreaterThan(tunnelSpeed("slow", 1));
    expect(tunnelSpeed("slow", 1)).toBeGreaterThan(tunnelSpeed("slow", 0.2));
    expect(tunnelSpeed("fast", 1.5)).toBeGreaterThan(tunnelSpeed("fast", 1));
  });

  it("keeps drifting in silence, so the walls never stop dead between songs", () => {
    expect(tunnelSpeed("slow", 0)).toBeGreaterThan(0);
    expect(tunnelSpeed("slow", 0)).toBeLessThan(SLOW_METRES_PER_SECOND);
  });

  it("is capped, so a loud passage is not a rollercoaster", () => {
    expect(tunnelSpeed("slow", 5)).toBeCloseTo(SLOW_METRES_PER_SECOND * MAX_SPEED_FACTOR);
    expect(tunnelSpeed("slow", 500)).toBe(tunnelSpeed("slow", 5));
    expect(tunnelSpeed("fast", Number.POSITIVE_INFINITY)).toBeCloseTo(FAST_METRES_PER_SECOND * MAX_SPEED_FACTOR);
    expect(MAX_SPEED_FACTOR).toBeLessThanOrEqual(2);
  });

  it("is never negative or NaN", () => {
    for (const setting of TUNNEL_SPEEDS) {
      for (const bass of [-1, -1000, Number.NaN, Number.NEGATIVE_INFINITY, 0, 7]) {
        const speed = tunnelSpeed(setting, bass);
        expect(Number.isFinite(speed)).toBe(true);
        expect(speed).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("smoothedLevel", () => {
  it("moves part of the way towards the new level", () => {
    const smoothed = smoothedLevel(1, 3, 1 / 72);
    expect(smoothed).toBeGreaterThan(1);
    expect(smoothed).toBeLessThan(1.5);
  });

  it("covers the same ground in one long frame as in several short ones", () => {
    const inOneStep = smoothedLevel(1, 3, 0.1);
    let inTenSteps = 1;
    for (let step = 0; step < 10; step++) inTenSteps = smoothedLevel(inTenSteps, 3, 0.01);
    expect(inTenSteps).toBeCloseTo(inOneStep, 10);
  });

  it("arrives after a long gap and never overshoots", () => {
    expect(smoothedLevel(1, 3, 60)).toBeCloseTo(3);
    expect(smoothedLevel(1, 3, 60)).toBeLessThanOrEqual(3);
    expect(smoothedLevel(3, 0, 60)).toBeGreaterThanOrEqual(0);
  });

  it("stays put when no time has passed, or time is nonsense", () => {
    expect(smoothedLevel(1.2, 3, 0)).toBe(1.2);
    expect(smoothedLevel(1.2, 3, -1)).toBe(1.2);
    expect(smoothedLevel(1.2, 3, Number.NaN)).toBe(1.2);
  });

  it("ignores a level that is not a number, so one bad frame cannot poison the rest", () => {
    expect(smoothedLevel(1.2, Number.NaN, 0.01)).toBe(1.2);
    expect(smoothedLevel(1.2, Number.POSITIVE_INFINITY, 0.01)).toBe(1.2);
  });
});

describe("advanceScroll", () => {
  it("adds the distance travelled this frame", () => {
    expect(advanceScroll(1, 2, 0.5, 10)).toBeCloseTo(2);
  });

  it("wraps at the period, so it keeps its precision over a long session", () => {
    expect(advanceScroll(9.5, 2, 0.5, 10)).toBeCloseTo(0.5);
    expect(advanceScroll(0, 1, 12345.25, 10)).toBeCloseTo(5.25);
  });

  it("stays within the period whatever it is given", () => {
    for (const [offset, speed, delta] of [[0, 6, 3600], [9.999, 0.001, 0.011], [3, -4, 2], [0, 0, 0]]) {
      const scroll = advanceScroll(offset, speed, delta, 10);
      expect(scroll).toBeGreaterThanOrEqual(0);
      expect(scroll).toBeLessThan(10);
    }
  });

  it("does not move when still or when time is nonsense", () => {
    expect(advanceScroll(4, 0, 0.5, 10)).toBe(4);
    expect(advanceScroll(4, 2, Number.NaN, 10)).toBe(4);
    expect(advanceScroll(4, Number.NaN, 0.5, 10)).toBe(4);
  });
});
