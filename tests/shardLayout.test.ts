import { describe, expect, it } from "vitest";
import { seededRandom } from "../src/web/scenes/seededRandom";
import {
  MAX_DRIFT_METRES,
  MAX_FACING_ANGLE_RADIANS,
  MAX_TILT_RADIANS,
  NEAR_ZONE_METRES,
  OUTER_RADIUS_METRES,
  SHARD_COUNT,
  generateShardLayout,
  shardHalfDiagonal,
  type ShardPanel,
  type Vector,
} from "../src/web/scenes/shardLayout";

const SEEDS = [1, 2, 3, 7, 42, 1234, 99999];

const length = (vector: Vector): number => Math.hypot(vector[0], vector[1], vector[2]);
const dot = (first: Vector, second: Vector): number =>
  first[0] * second[0] + first[1] * second[1] + first[2] * second[2];
const distance = (first: Vector, second: Vector): number =>
  Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2]);

function everyPanel(check: (panel: ShardPanel, seed: number) => void): void {
  for (const seed of SEEDS) for (const panel of generateShardLayout(SHARD_COUNT, seed)) check(panel, seed);
}

describe("generateShardLayout", () => {
  it("returns the count asked for, about 40 by default, and always terminates", () => {
    expect(SHARD_COUNT).toBeGreaterThanOrEqual(30);
    expect(SHARD_COUNT).toBeLessThanOrEqual(50);
    for (const seed of SEEDS) expect(generateShardLayout(SHARD_COUNT, seed)).toHaveLength(SHARD_COUNT);
    expect(generateShardLayout(0, 1)).toHaveLength(0);
    // Far more panels than fit without touching: it must still hand back every one.
    expect(generateShardLayout(400, 1)).toHaveLength(400);
  });

  it("gives the identical layout for the same seed and another for a different seed", () => {
    expect(generateShardLayout(SHARD_COUNT, 5)).toEqual(generateShardLayout(SHARD_COUNT, 5));
    expect(generateShardLayout(SHARD_COUNT, 5)).not.toEqual(generateShardLayout(SHARD_COUNT, 6));
  });

  it("keeps every part of every panel out of the viewer's near zone, at its furthest drift", () => {
    everyPanel((panel) => {
      // Tilt turns a panel about its own centre, so the half diagonal covers any tilt.
      const nearestPoint = length(panel.centre) - MAX_DRIFT_METRES - shardHalfDiagonal(panel);
      expect(nearestPoint).toBeGreaterThanOrEqual(NEAR_ZONE_METRES);
    });
  });

  it("keeps the drift within the maximum the near zone was checked with", () => {
    everyPanel((panel) => {
      expect(length(panel.driftAlong)).toBeLessThanOrEqual(MAX_DRIFT_METRES + 1e-9);
      expect(length(panel.driftAlong)).toBeGreaterThan(0.05);
      // The second axis is shorter and at right angles, so the ellipse never leaves the first one's reach.
      expect(length(panel.driftAcross)).toBeLessThanOrEqual(length(panel.driftAlong));
      expect(Math.abs(dot(panel.driftAlong, panel.driftAcross))).toBeLessThan(1e-9);
      expect((2 * Math.PI) / panel.driftRate).toBeGreaterThanOrEqual(10);
    });
  });

  it("keeps every panel inside the outer radius", () => {
    everyPanel((panel) => {
      const farthestPoint = length(panel.centre) + MAX_DRIFT_METRES + shardHalfDiagonal(panel);
      expect(farthestPoint).toBeLessThanOrEqual(OUTER_RADIUS_METRES);
    });
  });

  it("gives each panel an orthonormal frame that roughly faces the viewer", () => {
    everyPanel((panel) => {
      for (const axis of [panel.right, panel.up, panel.normal]) expect(length(axis)).toBeCloseTo(1, 9);
      expect(dot(panel.right, panel.up)).toBeCloseTo(0, 9);
      expect(dot(panel.right, panel.normal)).toBeCloseTo(0, 9);
      expect(dot(panel.up, panel.normal)).toBeCloseTo(0, 9);
      const towardsViewer = panel.centre.map((part) => -part / length(panel.centre)) as unknown as Vector;
      expect(dot(panel.normal, towardsViewer)).toBeGreaterThanOrEqual(Math.cos(MAX_FACING_ANGLE_RADIANS) - 1e-9);
    });
  });

  it("cannot be tilted edge-on to the viewer, even at full tilt on both axes", () => {
    expect(MAX_FACING_ANGLE_RADIANS + 2 * MAX_TILT_RADIANS).toBeLessThan((70 * Math.PI) / 180);
    everyPanel((panel) => {
      expect(Math.abs(panel.midTilt)).toBeLessThanOrEqual(MAX_TILT_RADIANS);
      expect(Math.abs(panel.trebleTilt)).toBeLessThanOrEqual(MAX_TILT_RADIANS);
    });
  });

  it("varies the angles, sizes and depths", () => {
    for (const seed of SEEDS) {
      const panels = generateShardLayout(SHARD_COUNT, seed);
      const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);
      expect(spread(panels.map((panel) => length(panel.centre)))).toBeGreaterThan(2);
      expect(spread(panels.map((panel) => panel.width))).toBeGreaterThan(0.8);
      expect(spread(panels.map((panel) => panel.width / panel.height))).toBeGreaterThan(0.5);
      expect(new Set(panels.map((panel) => panel.normal.join())).size).toBe(SHARD_COUNT);
    }
  });

  it("gives each panel its own region of the frame, inside it and with the panel's shape", () => {
    everyPanel((panel) => {
      const [left, bottom, across, down] = panel.region;
      expect(left).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeGreaterThanOrEqual(0);
      expect(left + across).toBeLessThanOrEqual(1);
      expect(bottom + down).toBeLessThanOrEqual(1);
      expect(across).toBeGreaterThan(0.1);
      expect(down).toBeGreaterThan(0.1);
      expect(across / down).toBeCloseTo(panel.width / panel.height, 9);
    });
    for (const seed of SEEDS) {
      const regions = generateShardLayout(SHARD_COUNT, seed).map((panel) => panel.region.join());
      expect(new Set(regions).size).toBe(SHARD_COUNT);
    }
  });

  it("leaves no direction empty: wherever the viewer looks there are panels", () => {
    const random = seededRandom(11);
    const directions: Vector[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (let index = 0; index < 300; index++) {
      const height = random() * 2 - 1;
      const turn = random() * 2 * Math.PI;
      const ring = Math.sqrt(1 - height * height);
      directions.push([ring * Math.cos(turn), height, ring * Math.sin(turn)]);
    }
    const withinView = Math.cos((45 * Math.PI) / 180);
    for (const seed of SEEDS) {
      const panels = generateShardLayout(SHARD_COUNT, seed);
      for (const direction of directions) {
        const inView = panels.filter((panel) => dot(panel.centre, direction) / length(panel.centre) > withinView);
        expect(inView.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("keeps panels clear of each other at rest", () => {
    for (const seed of SEEDS) {
      const panels = generateShardLayout(SHARD_COUNT, seed);
      for (const [index, panel] of panels.entries()) {
        for (const other of panels.slice(index + 1)) {
          // Spheres round each panel: stricter than the flat panels need, and simple to be sure of.
          expect(distance(panel.centre, other.centre)).toBeGreaterThan(
            shardHalfDiagonal(panel) + shardHalfDiagonal(other),
          );
        }
      }
    }
  });
});
