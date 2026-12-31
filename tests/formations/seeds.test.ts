import { describe, expect, it } from "vitest";
import {
  createSwarmSeeds,
  mirroredFrameCoordinate,
  seedsOfPoint,
  unitDirection,
  type SwarmSeedOptions,
} from "../../src/web/scenes/formations/seeds";

const OPTIONS: SwarmSeedOptions = { count: 8000, tilesAcross: 4, tilesDown: 2, seed: 11 };
const SEED_NAMES = ["rise", "turn", "depth", "phase", "lane", "stagger", "size", "twinkle"] as const;

describe("createSwarmSeeds", () => {
  it("gives each point its seeds and its spot in the frame, as arrays the geometry takes", () => {
    const seeds = createSwarmSeeds(OPTIONS);
    expect(seeds.places.length).toBe(OPTIONS.count * 3);
    expect(seeds.motions.length).toBe(OPTIONS.count * 3);
    expect(seeds.looks.length).toBe(OPTIONS.count * 2);
    expect(seeds.frameCoordinates.length).toBe(OPTIONS.count * 2);
  });

  it("gives identical arrays for the same seed and different ones for another", () => {
    const first = createSwarmSeeds(OPTIONS);
    expect(createSwarmSeeds(OPTIONS)).toEqual(first);
    expect(createSwarmSeeds({ ...OPTIONS, seed: OPTIONS.seed + 1 }).places).not.toEqual(first.places);
  });

  it("keeps every seed and every frame coordinate within 0..1", () => {
    const seeds = createSwarmSeeds(OPTIONS);
    for (const values of [seeds.places, seeds.motions, seeds.looks, seeds.frameCoordinates]) {
      expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...values)).toBeLessThanOrEqual(1);
    }
  });

  it("spreads every seed evenly, so no formation built from them is lopsided", () => {
    const seeds = createSwarmSeeds(OPTIONS);
    for (const name of SEED_NAMES) {
      const values = Array.from({ length: OPTIONS.count }, (_unused, point) => seedsOfPoint(seeds, point)[name]);
      const lowerHalf = values.filter((value) => value < 0.5).length;
      expect(lowerHalf).toBeGreaterThan(OPTIONS.count * 0.45);
      expect(lowerHalf).toBeLessThan(OPTIONS.count * 0.55);
    }
  });

  it("gives each point the frame coordinate of its own direction, so the swarm shows the picture", () => {
    const seeds = createSwarmSeeds(OPTIONS);
    for (const point of [0, 1, 777, OPTIONS.count - 1]) {
      const direction = unitDirection(seedsOfPoint(seeds, point));
      const expected = mirroredFrameCoordinate(direction.x, direction.y, direction.z, OPTIONS.tilesAcross, OPTIONS.tilesDown);
      expect(seeds.frameCoordinates[point * 2]).toBeCloseTo(expected.across, 4);
      expect(seeds.frameCoordinates[point * 2 + 1]).toBeCloseTo(expected.down, 4);
    }
  });

  it("makes empty arrays for no points", () => {
    expect(createSwarmSeeds({ ...OPTIONS, count: 0 }).places.length).toBe(0);
  });
});

describe("unitDirection", () => {
  it("is one unit long, straight up at no rise and straight down at full rise", () => {
    const seeds = seedsOfPoint(createSwarmSeeds(OPTIONS), 5);
    const direction = unitDirection(seeds);
    expect(Math.hypot(direction.x, direction.y, direction.z)).toBeCloseTo(1);
    expect(unitDirection({ ...seeds, rise: 0 }).y).toBeCloseTo(1);
    expect(unitDirection({ ...seeds, rise: 1 }).y).toBeCloseTo(-1);
  });

  it("covers every direction, with no half or cap left thin", () => {
    const seeds = createSwarmSeeds(OPTIONS);
    const directions = Array.from({ length: OPTIONS.count }, (_unused, point) => unitDirection(seedsOfPoint(seeds, point)));
    const perOctant = new Array<number>(8).fill(0);
    for (const { x, y, z } of directions) perOctant[(x > 0 ? 1 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 4 : 0)] += 1;
    for (const inOctant of perOctant) expect(inOctant).toBeGreaterThan((OPTIONS.count / 8) * 0.8);
    // A cap within 30 degrees of straight up holds (1 - cos 30) / 2 of an even spread.
    const capShare = directions.filter(({ y }) => y > Math.cos(Math.PI / 6)).length / OPTIONS.count;
    expect(capShare).toBeGreaterThan(0.05);
    expect(capShare).toBeLessThan(0.085);
  });
});

describe("mirroredFrameCoordinate", () => {
  it("does not depend on how far away the point is", () => {
    expect(mirroredFrameCoordinate(1, 2, -3, 4, 2)).toEqual(mirroredFrameCoordinate(2, 4, -6, 4, 2));
  });

  it("gives neighbouring directions neighbouring coordinates", () => {
    const here = mirroredFrameCoordinate(0.3, 0.2, -1, 4, 2);
    const next = mirroredFrameCoordinate(0.301, 0.2, -1, 4, 2);
    expect(Math.abs(here.across - next.across)).toBeLessThan(0.01);
    expect(Math.abs(here.down - next.down)).toBeLessThan(0.01);
  });

  it("meets itself with no seam where the longitude wraps round, behind the viewer", () => {
    const oneSide = mirroredFrameCoordinate(0.0001, 0, 1, 4, 2);
    const otherSide = mirroredFrameCoordinate(-0.0001, 0, 1, 4, 2);
    expect(oneSide.across).toBeCloseTo(otherSide.across, 3);
  });

  it("stays within the frame for every direction, the poles included", () => {
    for (const [x, y, z] of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0.5, -0.5, 0.7]]) {
      const { across, down } = mirroredFrameCoordinate(x, y, z, 4, 2);
      expect(across).toBeGreaterThanOrEqual(0);
      expect(across).toBeLessThanOrEqual(1);
      expect(down).toBeGreaterThanOrEqual(0);
      expect(down).toBeLessThanOrEqual(1);
    }
  });
});
