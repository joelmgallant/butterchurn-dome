import { describe, expect, it } from "vitest";
import {
  ORB_DISTANCE_M,
  ORB_GLSL,
  ORB_HEIGHT_M,
  ORB_RADIUS_M,
  WAVE_REACH,
  orbCentre,
  orbPosition,
  orbRadius,
  waveformCoordinate,
} from "../../src/web/scenes/formations/orb";
import { createSwarmSeeds, seedsOfPoint, unitDirection } from "../../src/web/scenes/formations/seeds";
import { RESTING_EXTRAS } from "../../src/web/scenes/formations/shared";
import { MAX_PULSE_SCALE, MIN_PULSE_SCALE } from "../../src/web/scenes/particlePulse";
import { AVERAGE_AUDIO } from "../../src/web/scenes/swarmMotion";

const bass = (level: number) => ({ ...AVERAGE_AUDIO, bass: level });
const SEEDS = createSwarmSeeds({ count: 500, tilesAcross: 4, tilesDown: 2, seed: 3 });
const points = Array.from({ length: 500 }, (_unused, point) => seedsOfPoint(SEEDS, point));

function fromCentre(position: { x: number; y: number; z: number }): number {
  const [x, y, z] = orbCentre();
  return Math.hypot(position.x - x, position.y - y, position.z - z);
}

describe("orbRadius", () => {
  it("is the resting radius in silence at average bass", () => {
    expect(orbRadius(0, AVERAGE_AUDIO)).toBe(ORB_RADIUS_M);
  });

  it("pushes a point out and in along its radius with the waveform", () => {
    expect(orbRadius(1, AVERAGE_AUDIO)).toBeCloseTo(ORB_RADIUS_M * (1 + WAVE_REACH));
    expect(orbRadius(-1, AVERAGE_AUDIO)).toBeCloseTo(ORB_RADIUS_M * (1 - WAVE_REACH));
  });

  it("swells the whole orb with bass", () => {
    expect(orbRadius(0, bass(2))).toBeGreaterThan(orbRadius(0, AVERAGE_AUDIO));
    expect(orbRadius(0, bass(0))).toBeLessThan(orbRadius(0, AVERAGE_AUDIO));
  });

  it("stays a thin shell: the waveform moves a point much less than the radius", () => {
    expect(WAVE_REACH).toBeLessThan(0.5);
  });

  it("is bounded however loud the bass, so the orb never reaches the viewer 1.5 m away", () => {
    expect(orbRadius(1, bass(1000))).toBeCloseTo(ORB_RADIUS_M * MAX_PULSE_SCALE * (1 + WAVE_REACH));
    expect(orbRadius(1, bass(1000))).toBeLessThan(1.2);
    expect(orbRadius(-1, bass(-1000))).toBeCloseTo(ORB_RADIUS_M * MIN_PULSE_SCALE * (1 - WAVE_REACH));
    expect(orbRadius(-1, bass(-1000))).toBeGreaterThan(0);
  });

  it("holds its resting size for a bass level that is not a number", () => {
    expect(orbRadius(0, bass(Number.NaN))).toBe(ORB_RADIUS_M);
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

describe("orbPosition", () => {
  it("sits 1.5 m ahead of the viewer at chest height", () => {
    expect(orbCentre()).toEqual([0, ORB_HEIGHT_M, -ORB_DISTANCE_M]);
    expect(ORB_DISTANCE_M).toBe(1.5);
    expect(ORB_HEIGHT_M).toBe(1.2);
  });

  it("puts every point on the ball at rest, out along its own direction", () => {
    for (const seeds of points) expect(fromCentre(orbPosition(seeds, 0, AVERAGE_AUDIO))).toBeCloseTo(ORB_RADIUS_M);
    const direction = unitDirection(points[4]);
    const position = orbPosition(points[4], 0, AVERAGE_AUDIO);
    expect(position.x).toBeCloseTo(direction.x * ORB_RADIUS_M);
    expect(position.y - ORB_HEIGHT_M).toBeCloseTo(direction.y * ORB_RADIUS_M);
  });

  it("reads the waveform at the point's latitude and moves along its radius by it", () => {
    const asked: number[] = [];
    const wave = (along: number) => {
      asked.push(along);
      return 0.5;
    };
    const pushed = orbPosition(points[4], 0, AVERAGE_AUDIO, { ...RESTING_EXTRAS, wave });
    expect(asked).toEqual([waveformCoordinate(unitDirection(points[4]).y)]);
    expect(fromCentre(pushed)).toBeCloseTo(ORB_RADIUS_M * (1 + WAVE_REACH * 0.5));
  });

  it("does not depend on the clock or on the viewer's height, and shows every point in full", () => {
    const now = orbPosition(points[1], 0, AVERAGE_AUDIO);
    expect(orbPosition(points[1], 999, AVERAGE_AUDIO, { ...RESTING_EXTRAS, headHeight: 1 })).toEqual(now);
    expect(now.brightness).toBe(1);
  });
});

describe("the shader chunk", () => {
  it("declares the function the swarm shader calls", () => {
    expect(ORB_GLSL).toContain("vec4 orbFormation(PointSeeds seeds, float clock)");
  });
});
