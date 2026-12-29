import { describe, expect, it } from "vitest";
import {
  ARM_WIND_TURNS,
  GALAXY_ARMS,
  GALAXY_DISTANCE_M,
  GALAXY_GLSL,
  GALAXY_HEIGHT_M,
  GALAXY_RADIUS_M,
  GALAXY_TILT_RADIANS,
  GALAXY_TURN_SECONDS,
  armWinding,
  galaxyCentre,
  galaxyPlace,
  galaxyPosition,
} from "../../src/web/scenes/formations/galaxy";
import { createSwarmSeeds, seedsOfPoint, type PointSeeds } from "../../src/web/scenes/formations/seeds";
import { AVERAGE_AUDIO } from "../../src/web/scenes/swarmMotion";

const COUNT = 3000;
const SEEDS = createSwarmSeeds({ count: COUNT, tilesAcross: 4, tilesDown: 2, seed: 13 });
const points = Array.from({ length: COUNT }, (_unused, point) => seedsOfPoint(SEEDS, point));
const bass = (level: number) => ({ ...AVERAGE_AUDIO, bass: level });
/** A point in the plane of the disc, so its distance from the centre is its radius. */
const inPlane = (overrides: Partial<PointSeeds>): PointSeeds => ({ ...points[0], depth: 0.5, ...overrides });

function fromCentre(position: { x: number; y: number; z: number }): number {
  const [x, y, z] = galaxyCentre();
  return Math.hypot(position.x - x, position.y - y, position.z - z);
}

/** The point's bearing in the disc's own plane, as a share of a turn, with the tilt undone. */
function bearingInDisc(position: { x: number; y: number; z: number }): number {
  const up = position.y - GALAXY_HEIGHT_M;
  const back = position.z + GALAXY_DISTANCE_M;
  const along = -up * Math.sin(GALAXY_TILT_RADIANS) + back * Math.cos(GALAXY_TILT_RADIANS);
  return Math.atan2(along, position.x) / (2 * Math.PI);
}

const turnsBetween = (from: number, to: number) => ((((to - from) % 1) + 1.5) % 1) - 0.5;

describe("galaxyPlace", () => {
  it("gathers the points into arms, with lanes between them", () => {
    const withinArm = points.map((seeds) => (galaxyPlace(seeds).bearing * GALAXY_ARMS) % 1);
    const nearMiddle = withinArm.filter((share) => Math.abs(share - 0.5) < 0.125).length;
    const nearEdge = withinArm.filter((share) => Math.abs(share - 0.5) > 0.375).length;
    expect(nearMiddle).toBeGreaterThan(COUNT * 0.4);
    expect(nearEdge).toBeLessThan(COUNT * 0.1);
  });

  it("fills every arm about equally, and keeps each point near its own bearing so the picture wraps round", () => {
    for (let arm = 0; arm < GALAXY_ARMS; arm++) {
      const inArm = points.filter((seeds) => Math.floor(galaxyPlace(seeds).bearing * GALAXY_ARMS) === arm).length;
      expect(inArm).toBeGreaterThan((COUNT / GALAXY_ARMS) * 0.85);
    }
    for (const seeds of points.slice(0, 200)) {
      expect(Math.abs(galaxyPlace(seeds).bearing - seeds.turn)).toBeLessThan(0.5 / GALAXY_ARMS);
    }
  });
});

describe("galaxyPosition", () => {
  it("is 1.2 m in radius, centred 2.5 m ahead at 1.4 m, and tilted about 60 degrees", () => {
    expect(galaxyCentre()).toEqual([0, 1.4, -2.5]);
    expect(GALAXY_RADIUS_M).toBe(1.2);
    expect(GALAXY_TILT_RADIANS).toBeCloseTo(Math.PI / 3);
    const distances = points.map((seeds) => fromCentre(galaxyPosition(seeds, 0, AVERAGE_AUDIO)));
    expect(Math.max(...distances)).toBeLessThanOrEqual(GALAXY_RADIUS_M + 1e-9);
    expect(Math.max(...distances)).toBeGreaterThan(GALAXY_RADIUS_M * 0.98);
  });

  it("faces the viewer: the far side of the disc is higher than the near side", () => {
    const heights = points.map((seeds) => galaxyPosition(seeds, 0, AVERAGE_AUDIO));
    const far = heights.filter(({ z }) => z < -GALAXY_DISTANCE_M - 0.3);
    const near = heights.filter(({ z }) => z > -GALAXY_DISTANCE_M + 0.3);
    const mean = (values: { y: number }[]) => values.reduce((sum, { y }) => sum + y, 0) / values.length;
    expect(mean(far)).toBeGreaterThan(GALAXY_HEIGHT_M + 0.3);
    expect(mean(near)).toBeLessThan(GALAXY_HEIGHT_M - 0.3);
  });

  it("turns: a point keeps its distance from the centre and goes round at a steady, slow rate", () => {
    const seeds = inPlane({ rise: 0.7, turn: 0.3 });
    const start = galaxyPosition(seeds, 0, AVERAGE_AUDIO);
    for (let clock = 0; clock < GALAXY_TURN_SECONDS; clock += 1.3) {
      expect(fromCentre(galaxyPosition(seeds, clock, AVERAGE_AUDIO))).toBeCloseTo(GALAXY_RADIUS_M * 0.7, 9);
    }
    const quarter = galaxyPosition(seeds, GALAXY_TURN_SECONDS / 4, AVERAGE_AUDIO);
    expect(Math.abs(turnsBetween(bearingInDisc(start), bearingInDisc(quarter)))).toBeCloseTo(0.25);
    const whole = galaxyPosition(seeds, GALAXY_TURN_SECONDS, AVERAGE_AUDIO);
    expect(whole.x).toBeCloseTo(start.x);
    expect(whole.y).toBeCloseTo(start.y);
    expect(GALAXY_TURN_SECONDS).toBeGreaterThanOrEqual(20);
  });

  it("turns as one: inner and outer points go through the same angle", () => {
    const turnedBy = (rise: number) => {
      const seeds = inPlane({ rise, turn: 0.1 });
      const before = bearingInDisc(galaxyPosition(seeds, 0, AVERAGE_AUDIO));
      return turnsBetween(before, bearingInDisc(galaxyPosition(seeds, 5, AVERAGE_AUDIO)));
    };
    expect(turnedBy(0.2)).toBeCloseTo(turnedBy(0.9));
  });

  it("winds its arms: further out, a point is further round", () => {
    const bearingAt = (rise: number) => bearingInDisc(galaxyPosition(inPlane({ rise, turn: 0.5 }), 0, AVERAGE_AUDIO));
    expect(Math.abs(turnsBetween(bearingAt(0.2), bearingAt(0.6)))).toBeCloseTo(ARM_WIND_TURNS * 0.4);
  });

  it("tightens its arms on bass and loosens them in quiet, moving the rim and leaving the core", () => {
    expect(armWinding(bass(3))).toBeGreaterThan(armWinding(AVERAGE_AUDIO));
    expect(armWinding(bass(0))).toBeLessThan(armWinding(AVERAGE_AUDIO));
    expect(armWinding(AVERAGE_AUDIO)).toBe(ARM_WIND_TURNS);
    const moved = (rise: number) => {
      const seeds = inPlane({ rise, turn: 0.5 });
      const resting = galaxyPosition(seeds, 0, AVERAGE_AUDIO);
      const loud = galaxyPosition(seeds, 0, bass(3));
      expect(fromCentre(loud)).toBeCloseTo(fromCentre(resting));
      return Math.hypot(loud.x - resting.x, loud.y - resting.y, loud.z - resting.z);
    };
    expect(moved(0.9)).toBeGreaterThan(moved(0.1) * 5);
  });

  it("is a thin disc, thickest at the core, and shows every point in full", () => {
    const offPlane = (rise: number) => {
      const top = galaxyPosition({ ...points[0], rise, turn: 0.2, depth: 1 }, 0, AVERAGE_AUDIO);
      const bottom = galaxyPosition({ ...points[0], rise, turn: 0.2, depth: 0 }, 0, AVERAGE_AUDIO);
      return Math.hypot(top.x - bottom.x, top.y - bottom.y, top.z - bottom.z);
    };
    expect(offPlane(0.05)).toBeGreaterThan(offPlane(0.9));
    expect(offPlane(0.05)).toBeLessThan(0.3);
    expect(galaxyPosition(points[3], 2, AVERAGE_AUDIO).brightness).toBe(1);
  });
});

describe("the shader chunk", () => {
  it("declares the function the swarm shader calls", () => {
    expect(GALAXY_GLSL).toContain("vec4 galaxyFormation(PointSeeds seeds, float clock)");
  });
});
