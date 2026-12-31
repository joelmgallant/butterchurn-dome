import { describe, expect, it } from "vitest";
import {
  RING_GLSL,
  RING_HEIGHT_M,
  RING_LIFT_M,
  RING_RADIUS_M,
  RING_TUBE_M,
  ringLift,
  ringPosition,
  ringWaveCoordinate,
} from "../../src/web/scenes/formations/ring";
import { createSwarmSeeds, seedsOfPoint } from "../../src/web/scenes/formations/seeds";
import { RESTING_EXTRAS } from "../../src/web/scenes/formations/shared";
import { AVERAGE_AUDIO } from "../../src/web/scenes/swarmMotion";

const COUNT = 3000;
const SEEDS = createSwarmSeeds({ count: COUNT, tilesAcross: 4, tilesDown: 2, seed: 23 });
const points = Array.from({ length: COUNT }, (_unused, point) => seedsOfPoint(SEEDS, point));
const withWave = (wave: (along: number) => number) => ({ ...RESTING_EXTRAS, wave });
const fromAxis = ({ x, z }: { x: number; z: number }) => Math.hypot(x, z);

describe("ringPosition", () => {
  it("is a thin hoop of 2 m radius round the viewer at 1.2 m when nothing is playing", () => {
    expect(RING_RADIUS_M).toBe(2);
    expect(RING_HEIGHT_M).toBe(1.2);
    for (const seeds of points) {
      const position = ringPosition(seeds, 0, AVERAGE_AUDIO);
      expect(Math.abs(fromAxis(position) - RING_RADIUS_M)).toBeLessThanOrEqual(RING_TUBE_M + 1e-9);
      expect(Math.abs(position.y - RING_HEIGHT_M)).toBeLessThanOrEqual(RING_TUBE_M + 1e-9);
    }
  });

  it("goes all the way round the viewer", () => {
    const perQuarter = [0, 0, 0, 0];
    for (const seeds of points) {
      const { x, z } = ringPosition(seeds, 0, AVERAGE_AUDIO);
      perQuarter[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)] += 1;
    }
    for (const inQuarter of perQuarter) expect(inQuarter).toBeGreaterThan((COUNT / 4) * 0.85);
  });

  it("keeps a point's radius and bearing whatever the waveform, the clock and the music do", () => {
    for (const seeds of points.slice(0, 200)) {
      const resting = ringPosition(seeds, 0, AVERAGE_AUDIO);
      const playing = ringPosition(seeds, 99, { bass: 4, mid: 0, treble: 3 }, withWave((along) => Math.sin(along * 30)));
      expect(fromAxis(playing)).toBeCloseTo(fromAxis(resting), 12);
      expect(playing.x).toBe(resting.x);
      expect(playing.z).toBe(resting.z);
    }
  });

  it("lifts points into bars where the waveform swings, whichever way it swings", () => {
    const seeds = { ...points[0], rise: 1, phase: 0.5 };
    expect(ringPosition(seeds, 0, AVERAGE_AUDIO, withWave(() => 0.5)).y).toBeCloseTo(RING_HEIGHT_M + RING_LIFT_M * 0.5);
    expect(ringPosition(seeds, 0, AVERAGE_AUDIO, withWave(() => -0.5)).y).toBeCloseTo(RING_HEIGHT_M + RING_LIFT_M * 0.5);
    expect(ringLift(0)).toBe(0);
    expect(ringLift(-1)).toBe(RING_LIFT_M);
  });

  it("fills each bar from the hoop up: a point's rise is how far up the bar it goes", () => {
    const heightAt = (rise: number) => ringPosition({ ...points[0], rise, phase: 0.5 }, 0, AVERAGE_AUDIO, withWave(() => 1)).y;
    expect(heightAt(0)).toBeCloseTo(RING_HEIGHT_M);
    expect(heightAt(0.5)).toBeCloseTo(RING_HEIGHT_M + RING_LIFT_M / 2);
    expect(heightAt(1)).toBeCloseTo(RING_HEIGHT_M + RING_LIFT_M);
  });

  it("reads the waveform by bearing alone, so every point on one bearing is in the same bar", () => {
    const asked: number[] = [];
    const wave = (along: number) => {
      asked.push(along);
      return 0;
    };
    ringPosition({ ...points[0], turn: 0.2, rise: 0.1 }, 0, AVERAGE_AUDIO, withWave(wave));
    ringPosition({ ...points[5], turn: 0.2, rise: 0.9 }, 0, AVERAGE_AUDIO, withWave(wave));
    expect(asked[0]).toBe(asked[1]);
    expect(asked[0]).toBe(ringWaveCoordinate({ ...points[0], turn: 0.2 }));
  });

  it("runs the waveform round the hoop with no seam where the hoop closes", () => {
    const justAfterStart = ringWaveCoordinate({ ...points[0], turn: 0.001 });
    const justBeforeEnd = ringWaveCoordinate({ ...points[0], turn: 0.999 });
    expect(justAfterStart).toBeCloseTo(justBeforeEnd, 6);
    for (const seeds of points.slice(0, 200)) {
      expect(ringWaveCoordinate(seeds)).toBeGreaterThanOrEqual(0);
      expect(ringWaveCoordinate(seeds)).toBeLessThanOrEqual(1);
    }
  });

  it("shows every point in full", () => {
    expect(ringPosition(points[2], 9, AVERAGE_AUDIO).brightness).toBe(1);
  });
});

describe("the shader chunk", () => {
  it("declares the function the swarm shader calls", () => {
    expect(RING_GLSL).toContain("vec4 ringFormation(PointSeeds seeds, float clock)");
  });
});
