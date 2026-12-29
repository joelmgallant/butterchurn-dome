import { describe, expect, it } from "vitest";
import {
  FADE_SHARE,
  GRAVITY_M_S2,
  TIME_WRAP_SECONDS,
  fountainAge,
  fountainFade,
  fountainPoint,
  loopSecondsFor,
  verticalSpeedFor,
  wrappableLoopSeconds,
  wrappedSeconds,
} from "../src/web/scenes/fountainMotion";
import { MAX_PULSE_SCALE } from "../src/web/scenes/particlePulse";

const LOOP = wrappableLoopSeconds(1.5);
const UP = verticalSpeedFor(LOOP);
const VELOCITY = [0.3, UP, -0.2] as const;
const AVERAGE_BASS = 1;

/** The point's place and fade at a moment of its loop, with phase 0 so seconds are its age. */
const at = (age: number, bass = AVERAGE_BASS) => fountainPoint(VELOCITY, LOOP, 0, age, bass);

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
    expect(wrappedSeconds(justAfter)).toBeCloseTo(0.01);
    expect(fountainAge(wrappedSeconds(justBefore), LOOP, 0.3)).toBeCloseTo(fountainAge(justBefore, LOOP, 0.3), 6);
    expect(fountainAge(wrappedSeconds(justAfter), LOOP, 0.3)).toBeCloseTo(fountainAge(justAfter, LOOP, 0.3), 6);
    expect(fountainAge(wrappedSeconds(7 * TIME_WRAP_SECONDS + 5), LOOP, 0.3)).toBeCloseTo(fountainAge(5, LOOP, 0.3), 6);
  });
});

describe("fountainPoint", () => {
  it("is at the base at the start of its loop", () => {
    for (const coordinate of at(0).offset) expect(coordinate).toBeCloseTo(0, 12);
  });

  it("is back at floor height when the loop ends", () => {
    expect(at(LOOP - 1e-9).offset[1]).toBeCloseTo(0, 6);
  });

  it("is never below the floor", () => {
    for (let step = 0; step <= 1000; step++) {
      expect(at((LOOP * step) / 1000).offset[1]).toBeGreaterThanOrEqual(0);
    }
  });

  it("peaks half way through the loop at the height its launch speed gives", () => {
    const peak = at(LOOP / 2).offset[1];
    expect(peak).toBeCloseTo((UP * UP) / (2 * GRAVITY_M_S2));
    expect(at(LOOP * 0.4).offset[1]).toBeLessThan(peak);
    expect(at(LOOP * 0.6).offset[1]).toBeLessThan(peak);
  });

  it("drifts outwards steadily along its launch direction", () => {
    const [x, , z] = at(LOOP / 2).offset;
    expect(x).toBeCloseTo((0.3 * LOOP) / 2);
    expect(z).toBeCloseTo((-0.2 * LOOP) / 2);
  });

  it("flies higher with more bass, and still lands when the loop ends", () => {
    expect(at(LOOP / 2, 2).offset[1]).toBeGreaterThan(at(LOOP / 2, 1).offset[1]);
    expect(at(LOOP / 2, 0.2).offset[1]).toBeLessThan(at(LOOP / 2, 1).offset[1]);
    expect(at(LOOP - 1e-9, 2).offset[1]).toBeCloseTo(0, 6);
  });

  it("is bounded however loud the bass", () => {
    const restingPeak = at(LOOP / 2).offset[1];
    expect(at(LOOP / 2, 1000).offset[1]).toBeCloseTo(restingPeak * MAX_PULSE_SCALE);
  });

  it("carries the fade for its moment in the loop", () => {
    expect(at(LOOP / 2).fade).toBe(1);
    expect(at(LOOP * 0.95).fade).toBeCloseTo(0.5);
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
