import { describe, expect, it } from "vitest";
import {
  TIME_WRAP_SECONDS,
  bassPulse,
  glslFloat,
  thereAndBack,
  wholeCyclesPerWrap,
  wrappedClock,
} from "../../src/web/scenes/formations/shared";
import { MAX_PULSE_SCALE } from "../../src/web/scenes/particlePulse";

describe("wrappedClock", () => {
  it("is page time until the wrap, then starts again", () => {
    expect(wrappedClock(12.5)).toBe(12.5);
    expect(wrappedClock(TIME_WRAP_SECONDS)).toBe(0);
    expect(wrappedClock(TIME_WRAP_SECONDS + 3)).toBeCloseTo(3);
  });

  it("never goes negative, so the shader's fract() sees what the reference does", () => {
    expect(wrappedClock(-1)).toBeCloseTo(TIME_WRAP_SECONDS - 1);
  });
});

describe("wholeCyclesPerWrap", () => {
  it("is a whole number near the cycle asked for, and never none", () => {
    expect(wholeCyclesPerWrap(8)).toBe(TIME_WRAP_SECONDS / 8);
    expect(Number.isInteger(wholeCyclesPerWrap(7.3))).toBe(true);
    expect(wholeCyclesPerWrap(TIME_WRAP_SECONDS * 10)).toBe(1);
  });
});

describe("bassPulse", () => {
  it("is 1 at average bass and clamped however loud", () => {
    expect(bassPulse({ bass: 1, mid: 1, treble: 1 })).toBe(1);
    expect(bassPulse({ bass: 1000, mid: 1, treble: 1 })).toBe(MAX_PULSE_SCALE);
  });
});

describe("glslFloat", () => {
  it("never writes a whole number as an integer, which GLSL would not take as a float", () => {
    expect(glslFloat(3600)).toBe("3600.0");
    expect(glslFloat(0.25)).toBe("0.25");
    expect(glslFloat(-2)).toBe("-2.0");
  });
});

describe("thereAndBack", () => {
  it("runs along the waveform and back, so a closed shape has no seam where its ends meet", () => {
    expect(thereAndBack(0)).toBe(0);
    expect(thereAndBack(0.25)).toBeCloseTo(0.5);
    expect(thereAndBack(0.5)).toBe(1);
    expect(thereAndBack(0.75)).toBeCloseTo(0.5);
    expect(thereAndBack(0.999)).toBeCloseTo(thereAndBack(0.001), 2);
  });

  it("repeats for every turn, forwards or backwards", () => {
    expect(thereAndBack(3.25)).toBeCloseTo(thereAndBack(0.25));
    expect(thereAndBack(-0.25)).toBeCloseTo(thereAndBack(0.75));
  });
});
