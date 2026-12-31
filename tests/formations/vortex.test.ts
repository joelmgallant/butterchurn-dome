import { describe, expect, it } from "vitest";
import { createSwarmSeeds, seedsOfPoint, type PointSeeds } from "../../src/web/scenes/formations/seeds";
import { RESTING_EXTRAS, TIME_WRAP_SECONDS } from "../../src/web/scenes/formations/shared";
import {
  BOB_CYCLES_PER_WRAP,
  BOB_REACH_M,
  INNER_RADIUS_M,
  INNER_TURN_SECONDS,
  OUTER_RADIUS_M,
  THICKNESS_M,
  VORTEX_GLSL,
  turnsPerWrapFor,
  vortexOrbit,
  vortexPosition,
  vortexWiden,
} from "../../src/web/scenes/formations/vortex";
import { AVERAGE_AUDIO } from "../../src/web/scenes/swarmMotion";

const COUNT = 2000;
const SEEDS = createSwarmSeeds({ count: COUNT, tilesAcross: 4, tilesDown: 2, seed: 9 });
const points = Array.from({ length: COUNT }, (_unused, point) => seedsOfPoint(SEEDS, point));
const HEAD = RESTING_EXTRAS.headHeight;
const bass = (level: number) => ({ ...AVERAGE_AUDIO, bass: level });

/** Seeds for a point at this radius, in the middle of the disc, starting on the x axis. */
function seedsAt(radius: number, overrides: Partial<PointSeeds> = {}): PointSeeds {
  const rise = (radius - INNER_RADIUS_M) / (OUTER_RADIUS_M - INNER_RADIUS_M);
  return { ...points[0], rise, turn: 0, depth: 0.5, phase: 0, ...overrides };
}

const distanceFromAxis = ({ x, z }: { x: number; z: number }) => Math.hypot(x, z);
const turnOf = ({ x, z }: { x: number; z: number }) => Math.atan2(z, x) / (2 * Math.PI);

describe("turnsPerWrapFor", () => {
  it("is a whole number, so the clock handed to the shader can start again without a jump", () => {
    for (const radius of [INNER_RADIUS_M, 1.3, 2.71, OUTER_RADIUS_M]) {
      expect(Number.isInteger(turnsPerWrapFor(radius))).toBe(true);
    }
  });

  it("takes the innermost points round in the time named for them", () => {
    expect(turnsPerWrapFor(INNER_RADIUS_M)).toBe(Math.round(TIME_WRAP_SECONDS / INNER_TURN_SECONDS));
  });

  it("falls with radius: inner points turn faster than outer ones", () => {
    expect(turnsPerWrapFor(INNER_RADIUS_M)).toBeGreaterThan(turnsPerWrapFor(2));
    expect(turnsPerWrapFor(2)).toBeGreaterThan(turnsPerWrapFor(OUTER_RADIUS_M));
    expect(turnsPerWrapFor(OUTER_RADIUS_M)).toBeGreaterThanOrEqual(1);
  });
});

describe("vortexOrbit", () => {
  const orbits = points.map(vortexOrbit);

  it("keeps every point between the inner and outer radius, and uses the whole range", () => {
    const radii = orbits.map((orbit) => orbit.radius);
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(INNER_RADIUS_M);
    expect(Math.max(...radii)).toBeLessThanOrEqual(OUTER_RADIUS_M);
    expect(Math.min(...radii)).toBeLessThan(INNER_RADIUS_M + 0.05);
    expect(Math.max(...radii)).toBeGreaterThan(OUTER_RADIUS_M - 0.05);
  });

  it("keeps every point's resting height where its bob cannot take it out of the disc", () => {
    for (const orbit of orbits) expect(Math.abs(orbit.height) + BOB_REACH_M).toBeLessThanOrEqual(THICKNESS_M / 2 + 1e-9);
  });

  it("gives each point the whole number of turns its radius calls for", () => {
    for (const orbit of orbits.slice(0, 100)) expect(orbit.turnsPerWrap).toBe(turnsPerWrapFor(orbit.radius));
  });
});

describe("vortexPosition", () => {
  it("starts at its radius, on its starting bearing, at head height", () => {
    const { x, y, z } = vortexPosition(seedsAt(2, { turn: 0.25 }), 0, AVERAGE_AUDIO);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(HEAD);
    expect(z).toBeCloseTo(2);
  });

  it("keeps its radius at average bass, all the way round", () => {
    const seeds = seedsAt(1.7, { turn: 0.4, phase: 0.2 });
    for (let seconds = 0; seconds < 120; seconds += 0.37) {
      expect(distanceFromAxis(vortexPosition(seeds, seconds, AVERAGE_AUDIO))).toBeCloseTo(1.7, 9);
    }
  });

  it("turns about the vertical axis at a steady rate", () => {
    const seeds = seedsAt(INNER_RADIUS_M);
    expect(turnOf(vortexPosition(seeds, INNER_TURN_SECONDS / 4, AVERAGE_AUDIO))).toBeCloseTo(0.25);
    const { x, z } = vortexPosition(seeds, INNER_TURN_SECONDS, AVERAGE_AUDIO);
    expect(x).toBeCloseTo(INNER_RADIUS_M);
    expect(z).toBeCloseTo(0);
  });

  it("carries inner points through more angle each second than outer ones", () => {
    const angleInOneSecond = (radius: number) => turnOf(vortexPosition(seedsAt(radius), 1, AVERAGE_AUDIO));
    expect(angleInOneSecond(INNER_RADIUS_M)).toBeGreaterThan(angleInOneSecond(2));
    expect(angleInOneSecond(2)).toBeGreaterThan(angleInOneSecond(OUTER_RADIUS_M));
    expect(angleInOneSecond(OUTER_RADIUS_M)).toBeGreaterThan(0);
  });

  it("bobs slowly up and down by a little, and never leaves the disc", () => {
    for (const depth of [0, 0.5, 1]) {
      const heights = Array.from({ length: 400 }, (_unused, step) =>
        vortexPosition(seedsAt(2, { depth, phase: 0.13 }), step * 0.1, AVERAGE_AUDIO).y - HEAD,
      );
      expect(Math.max(...heights)).toBeLessThanOrEqual(THICKNESS_M / 2 + 1e-9);
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(-THICKNESS_M / 2 - 1e-9);
      expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(BOB_REACH_M);
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2 * BOB_REACH_M + 1e-9);
    }
    expect(TIME_WRAP_SECONDS / BOB_CYCLES_PER_WRAP).toBe(8);
  });

  it("gives points with different bob phases different heights at the same moment", () => {
    const first = vortexPosition(seedsAt(2, { phase: 0 }), 3, AVERAGE_AUDIO).y;
    const second = vortexPosition(seedsAt(2, { phase: 0.25 }), 3, AVERAGE_AUDIO).y;
    expect(first).not.toBeCloseTo(second);
  });

  it("is in the same place before and after the shader's clock starts again", () => {
    const seeds = seedsAt(1.3, { turn: 0.6, phase: 0.7 });
    const before = vortexPosition(seeds, 5, AVERAGE_AUDIO);
    const after = vortexPosition(seeds, TIME_WRAP_SECONDS + 5, AVERAGE_AUDIO);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    expect(after.z).toBeCloseTo(before.z, 6);
  });

  it("widens with bass, moving a point out along its own bearing", () => {
    const seeds = seedsAt(2, { turn: 0.1 });
    const resting = vortexPosition(seeds, 2, AVERAGE_AUDIO);
    const loud = vortexPosition(seeds, 2, bass(3));
    expect(distanceFromAxis(loud)).toBeGreaterThan(distanceFromAxis(resting));
    expect(turnOf(loud)).toBeCloseTo(turnOf(resting));
    expect(loud.y).toBeCloseTo(resting.y);
  });

  it("is centred on the head wherever it was when the swarm was placed, and shows every point in full", () => {
    const seated = vortexPosition(seedsAt(2), 0, AVERAGE_AUDIO, { ...RESTING_EXTRAS, headHeight: 1.1 });
    expect(seated.y).toBeCloseTo(1.1);
    expect(seated.brightness).toBe(1);
  });
});

describe("vortexWiden", () => {
  it("is 1 at average bass", () => {
    expect(vortexWiden(AVERAGE_AUDIO)).toBe(1);
  });

  it("widens only slightly, however loud or quiet, so the disc never closes on the viewer", () => {
    expect(vortexWiden(bass(1000))).toBeGreaterThan(1);
    expect(vortexWiden(bass(1000))).toBeLessThanOrEqual(1.15);
    expect(vortexWiden(bass(0))).toBeLessThan(1);
    expect(vortexWiden(bass(-1000))).toBeGreaterThanOrEqual(0.9);
    expect(INNER_RADIUS_M * vortexWiden(bass(-1000))).toBeGreaterThan(0.7);
  });

  it("holds its resting width for a bass level that is not a number", () => {
    expect(vortexWiden(bass(Number.NaN))).toBe(1);
  });
});

describe("the shader chunk", () => {
  it("declares the function the swarm shader calls", () => {
    expect(VORTEX_GLSL).toContain("vec4 vortexFormation(PointSeeds seeds, float clock)");
  });
});
