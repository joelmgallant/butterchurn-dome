import { describe, expect, it } from "vitest";
import {
  HEIGHT_WEAVE_M,
  RADIUS_WEAVE_M,
  RIBBONS_GLSL,
  RIBBON_COUNT,
  RIBBON_LAP_SECONDS,
  RIBBON_THICKNESS_M,
  RIBBON_WAVE_REACH_M,
  RIBBON_WIDTH_M,
  ribbonAlong,
  ribbonBand,
  ribbonMiddle,
  ribbonsPosition,
} from "../../src/web/scenes/formations/ribbons";
import { createSwarmSeeds, seedsOfPoint, type PointSeeds } from "../../src/web/scenes/formations/seeds";
import { RESTING_EXTRAS, thereAndBack } from "../../src/web/scenes/formations/shared";
import { AVERAGE_AUDIO } from "../../src/web/scenes/swarmMotion";

const COUNT = 3000;
const SEEDS = createSwarmSeeds({ count: COUNT, tilesAcross: 4, tilesDown: 2, seed: 17 });
const points = Array.from({ length: COUNT }, (_unused, point) => seedsOfPoint(SEEDS, point));
/** A point on the middle line of its band. */
const onMiddle = (overrides: Partial<PointSeeds>): PointSeeds => ({ ...points[0], rise: 0.5, depth: 0.5, ...overrides });

/** How far a point is from the middle line of its band at this moment. */
function fromMiddle(seeds: PointSeeds, clock: number, extras = RESTING_EXTRAS): number {
  const position = ribbonsPosition(seeds, clock, AVERAGE_AUDIO, extras);
  const middle = ribbonMiddle(ribbonBand(seeds), ribbonAlong(seeds, clock));
  return Math.hypot(position.x - middle.x, position.y - middle.y, position.z - middle.z);
}

describe("ribbonBand", () => {
  it("shares the points out among four bands", () => {
    expect(RIBBON_COUNT).toBe(4);
    for (let band = 0; band < RIBBON_COUNT; band++) {
      const inBand = points.filter((seeds) => ribbonBand(seeds) === band).length;
      expect(inBand).toBeGreaterThan((COUNT / RIBBON_COUNT) * 0.85);
    }
    expect(ribbonBand({ ...points[0], lane: 0.999999 })).toBe(RIBBON_COUNT - 1);
  });
});

describe("ribbonMiddle", () => {
  it("is a loop that closes on itself, round the viewer and out of their face", () => {
    for (let band = 0; band < RIBBON_COUNT; band++) {
      const start = ribbonMiddle(band, 0);
      const end = ribbonMiddle(band, 1);
      expect(end.x).toBeCloseTo(start.x);
      expect(end.y).toBeCloseTo(start.y);
      expect(end.z).toBeCloseTo(start.z);
      for (let along = 0; along < 1; along += 0.01) {
        const { x, y, z } = ribbonMiddle(band, along);
        expect(Math.hypot(x, z)).toBeGreaterThan(1.2);
        expect(y).toBeGreaterThan(0.4);
        expect(y).toBeLessThan(3);
      }
    }
  });

  it("weaves: a band moves in and out and up and down as it goes round", () => {
    const middles = Array.from({ length: 200 }, (_unused, step) => ribbonMiddle(1, step / 200));
    const radii = middles.map(({ x, z }) => Math.hypot(x, z));
    const heights = middles.map(({ y }) => y);
    expect(Math.max(...radii) - Math.min(...radii)).toBeCloseTo(2 * RADIUS_WEAVE_M, 2);
    expect(Math.max(...heights) - Math.min(...heights)).toBeCloseTo(2 * HEIGHT_WEAVE_M, 2);
  });

  it("puts the bands at different heights, round and above the viewer", () => {
    const meanHeight = (band: number) =>
      Array.from({ length: 100 }, (_unused, step) => ribbonMiddle(band, step / 100).y).reduce((sum, y) => sum + y, 0) / 100;
    for (let band = 1; band < RIBBON_COUNT; band++) expect(meanHeight(band)).toBeGreaterThan(meanHeight(band - 1));
    expect(meanHeight(RIBBON_COUNT - 1)).toBeGreaterThan(RESTING_EXTRAS.headHeight);
  });
});

describe("ribbonsPosition", () => {
  it("keeps a point on its band at every moment: within half the band's width of its middle line", () => {
    const reach = Math.hypot(RIBBON_WIDTH_M / 2, RIBBON_THICKNESS_M / 2);
    for (const seeds of points.slice(0, 300)) {
      for (const clock of [0, 3.3, 71, 1999.5]) expect(fromMiddle(seeds, clock)).toBeLessThanOrEqual(reach + 1e-9);
    }
    expect(fromMiddle(onMiddle({ turn: 0.3 }), 12)).toBeCloseTo(0, 9);
  });

  it("is a band and not a thread: points spread across its width", () => {
    const low = ribbonsPosition(onMiddle({ rise: 0, turn: 0.2 }), 0, AVERAGE_AUDIO);
    const high = ribbonsPosition(onMiddle({ rise: 1, turn: 0.2 }), 0, AVERAGE_AUDIO);
    expect(high.y - low.y).toBeCloseTo(RIBBON_WIDTH_M);
    expect(high.x).toBeCloseTo(low.x);
  });

  it("travels: a point moves along its band and is back where it started after a lap", () => {
    const seeds = onMiddle({ turn: 0.1, lane: 0.1 });
    expect(ribbonAlong(seeds, RIBBON_LAP_SECONDS / 4)).toBeCloseTo(0.35);
    const start = ribbonsPosition(seeds, 0, AVERAGE_AUDIO);
    const later = ribbonsPosition(seeds, 2, AVERAGE_AUDIO);
    expect(Math.hypot(later.x - start.x, later.z - start.z)).toBeGreaterThan(0.2);
    const lap = ribbonsPosition(seeds, RIBBON_LAP_SECONDS, AVERAGE_AUDIO);
    expect(lap.x).toBeCloseTo(start.x);
    expect(lap.z).toBeCloseTo(start.z);
  });

  it("sends neighbouring bands opposite ways", () => {
    const first = onMiddle({ turn: 0.5, lane: 0.1 });
    const second = onMiddle({ turn: 0.5, lane: 0.3 });
    expect(ribbonAlong(first, 1)).toBeGreaterThan(0.5);
    expect(ribbonAlong(second, 1)).toBeLessThan(0.5);
  });

  it("ripples with the waveform, read there and back along the band so it has no seam", () => {
    const asked: number[] = [];
    const wave = (along: number) => {
      asked.push(along);
      return 0.5;
    };
    const seeds = onMiddle({ turn: 0.3 });
    const resting = ribbonsPosition(seeds, 4, AVERAGE_AUDIO);
    const lifted = ribbonsPosition(seeds, 4, AVERAGE_AUDIO, { ...RESTING_EXTRAS, wave });
    expect(asked).toEqual([thereAndBack(ribbonAlong(seeds, 4))]);
    expect(lifted.y - resting.y).toBeCloseTo(RIBBON_WAVE_REACH_M * 0.5);
    expect(lifted.x).toBeCloseTo(resting.x);
  });

  it("shows every point in full", () => {
    expect(ribbonsPosition(points[2], 9, AVERAGE_AUDIO).brightness).toBe(1);
  });
});

describe("the shader chunk", () => {
  it("declares the function the swarm shader calls", () => {
    expect(RIBBONS_GLSL).toContain("vec4 ribbonsFormation(PointSeeds seeds, float clock)");
  });
});
