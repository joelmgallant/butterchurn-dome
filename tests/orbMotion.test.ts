import { describe, expect, it } from "vitest";
import { ORB_RADIUS_M, WAVE_REACH, orbRadius, waveformCoordinate } from "../src/web/scenes/orbMotion";
import { MAX_PULSE_SCALE, MIN_PULSE_SCALE } from "../src/web/scenes/particlePulse";

describe("orbRadius", () => {
  it("is the resting radius in silence at average bass", () => {
    expect(orbRadius(0, 1)).toBe(ORB_RADIUS_M);
  });

  it("pushes a point out and in along its radius with the waveform", () => {
    expect(orbRadius(1, 1)).toBeCloseTo(ORB_RADIUS_M * (1 + WAVE_REACH));
    expect(orbRadius(-1, 1)).toBeCloseTo(ORB_RADIUS_M * (1 - WAVE_REACH));
  });

  it("swells the whole orb with bass", () => {
    expect(orbRadius(0, 2)).toBeGreaterThan(orbRadius(0, 1));
    expect(orbRadius(0, 0)).toBeLessThan(orbRadius(0, 1));
  });

  it("stays a thin shell: the waveform moves a point much less than the radius", () => {
    expect(WAVE_REACH).toBeLessThan(0.5);
  });

  it("is bounded however loud the bass, so the orb never reaches the viewer 1.5 m away", () => {
    expect(orbRadius(1, 1000)).toBeCloseTo(ORB_RADIUS_M * MAX_PULSE_SCALE * (1 + WAVE_REACH));
    expect(orbRadius(1, 1000)).toBeLessThan(1.2);
    expect(orbRadius(-1, -1000)).toBeCloseTo(ORB_RADIUS_M * MIN_PULSE_SCALE * (1 - WAVE_REACH));
    expect(orbRadius(-1, -1000)).toBeGreaterThan(0);
  });

  it("holds its resting size for a bass level that is not a number", () => {
    expect(orbRadius(0, Number.NaN)).toBe(ORB_RADIUS_M);
  });
});

describe("waveformCoordinate", () => {
  it("runs along the waveform from the top of the orb to the bottom", () => {
    expect(waveformCoordinate(1)).toBeCloseTo(0);
    expect(waveformCoordinate(0)).toBeCloseTo(0.5);
    expect(waveformCoordinate(-1)).toBeCloseTo(1);
  });

  it("stays inside the waveform for a height rounded just past the sphere", () => {
    expect(waveformCoordinate(1.0000001)).toBe(0);
    expect(waveformCoordinate(-1.0000001)).toBe(1);
  });
});
