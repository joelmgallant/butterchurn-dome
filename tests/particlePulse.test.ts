import { describe, expect, it } from "vitest";
import {
  MAX_PULSE_SCALE,
  MIN_PULSE_SCALE,
  PULSE_ATTACK_SECONDS,
  PULSE_RELEASE_SECONDS,
  pulseScale,
  smoothedBass,
} from "../src/web/scenes/particlePulse";

const FRAME = 1 / 90;

describe("smoothedBass", () => {
  it("moves towards the raw level without reaching it in one frame", () => {
    const next = smoothedBass(1, 3, FRAME);
    expect(next).toBeGreaterThan(1);
    expect(next).toBeLessThan(3);
  });

  it("rises faster than it falls, so a beat hits and then eases away", () => {
    const rise = smoothedBass(1, 2, FRAME) - 1;
    const fall = 2 - smoothedBass(2, 1, FRAME);
    expect(rise).toBeGreaterThan(fall);
  });

  it("settles on a steady level", () => {
    let level = 0;
    for (let frame = 0; frame < 900; frame++) level = smoothedBass(level, 1.4, FRAME);
    expect(level).toBeCloseTo(1.4, 4);
  });

  it("covers the same ground in the same time at any frame rate", () => {
    let atNinety = 1;
    for (let frame = 0; frame < 9; frame++) atNinety = smoothedBass(atNinety, 2, 1 / 90);
    let atTen = smoothedBass(1, 2, 1 / 10);
    expect(atTen).toBeCloseTo(atNinety, 6);
    atTen = smoothedBass(2, 1, PULSE_RELEASE_SECONDS);
    expect(atTen).toBeCloseTo(1 + Math.exp(-1), 6);
    expect(smoothedBass(1, 2, PULSE_ATTACK_SECONDS)).toBeCloseTo(2 - Math.exp(-1), 6);
  });

  it("never overshoots, however long the frame", () => {
    expect(smoothedBass(1, 2, 60)).toBeLessThanOrEqual(2);
    expect(smoothedBass(1, 2, 60)).toBeCloseTo(2, 6);
  });

  it("holds its level through a frame with no usable time or level", () => {
    expect(smoothedBass(1.3, 2, 0)).toBe(1.3);
    expect(smoothedBass(1.3, 2, -1)).toBe(1.3);
    expect(smoothedBass(1.3, 2, Number.NaN)).toBe(1.3);
    expect(smoothedBass(1.3, Number.NaN, FRAME)).toBe(1.3);
  });
});

describe("pulseScale", () => {
  it("is 1 at average loudness", () => {
    expect(pulseScale(1)).toBeCloseTo(1, 10);
  });

  it("grows with the bass", () => {
    expect(pulseScale(1.5)).toBeGreaterThan(pulseScale(1));
    expect(pulseScale(1)).toBeGreaterThan(pulseScale(0.5));
  });

  it("cannot blow points up into blobs on a bass spike", () => {
    expect(pulseScale(50)).toBe(MAX_PULSE_SCALE);
    expect(MAX_PULSE_SCALE).toBeLessThanOrEqual(2);
  });

  it("cannot shrink points to nothing in silence", () => {
    expect(pulseScale(0)).toBe(MIN_PULSE_SCALE);
    expect(MIN_PULSE_SCALE).toBeGreaterThan(0.4);
  });

  it("falls back to the average for a level that is not a number", () => {
    expect(pulseScale(Number.NaN)).toBe(1);
  });
});
