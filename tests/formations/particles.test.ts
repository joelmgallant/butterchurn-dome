import { describe, expect, it } from "vitest";
import {
  PARTICLES_GLSL,
  PARTICLES_INNER_RADIUS_M,
  PARTICLES_OUTER_RADIUS_M,
  PARTICLES_POINT_DIAMETER_M,
  particlesPointDiameter,
  particlesPosition,
} from "../../src/web/scenes/formations/particles";
import { createSwarmSeeds, seedsOfPoint, unitDirection } from "../../src/web/scenes/formations/seeds";
import { RESTING_EXTRAS } from "../../src/web/scenes/formations/shared";
import { MAX_PULSE_SCALE, MIN_PULSE_SCALE } from "../../src/web/scenes/particlePulse";
import { AVERAGE_AUDIO } from "../../src/web/scenes/swarmMotion";

const COUNT = 4000;
const SEEDS = createSwarmSeeds({ count: COUNT, tilesAcross: 4, tilesDown: 2, seed: 7 });
const HEAD = RESTING_EXTRAS.headHeight;
const points = Array.from({ length: COUNT }, (_unused, point) => seedsOfPoint(SEEDS, point));
const fromHead = points.map((seeds) => {
  const { x, y, z } = particlesPosition(seeds, 0, AVERAGE_AUDIO);
  return Math.hypot(x, y - HEAD, z);
});

describe("particlesPosition", () => {
  it("keeps every point inside the shell round the viewer's head, and out of their face", () => {
    expect(Math.min(...fromHead)).toBeGreaterThanOrEqual(PARTICLES_INNER_RADIUS_M - 1e-9);
    expect(Math.max(...fromHead)).toBeLessThanOrEqual(PARTICLES_OUTER_RADIUS_M + 1e-9);
  });

  it("uses the whole depth of the shell, as many points near as far", () => {
    const depth = PARTICLES_OUTER_RADIUS_M - PARTICLES_INNER_RADIUS_M;
    const nearThird = fromHead.filter((distance) => distance < PARTICLES_INNER_RADIUS_M + depth / 3).length;
    const farThird = fromHead.filter((distance) => distance > PARTICLES_OUTER_RADIUS_M - depth / 3).length;
    expect(nearThird).toBeGreaterThan(COUNT * 0.28);
    expect(farThird).toBeGreaterThan(COUNT * 0.28);
  });

  it("puts each point out along its own direction, so it shows the colour of that direction", () => {
    const seeds = points[3];
    const direction = unitDirection(seeds);
    const { x, y, z } = particlesPosition(seeds, 0, AVERAGE_AUDIO);
    const distance = Math.hypot(x, y - HEAD, z);
    expect(x / distance).toBeCloseTo(direction.x);
    expect((y - HEAD) / distance).toBeCloseTo(direction.y);
    expect(z / distance).toBeCloseTo(direction.z);
  });

  it("is centred on the head wherever it was when the swarm was placed", () => {
    const seated = particlesPosition(points[0], 0, AVERAGE_AUDIO, { ...RESTING_EXTRAS, headHeight: 1.1 });
    const standing = particlesPosition(points[0], 0, AVERAGE_AUDIO);
    expect(standing.y - seated.y).toBeCloseTo(HEAD - 1.1);
    expect(standing.x).toBe(seated.x);
  });

  it("has no motion of its own, is the same on every call and shows every point in full", () => {
    const now = particlesPosition(points[9], 0, AVERAGE_AUDIO);
    expect(particlesPosition(points[9], 1234.5, { bass: 3, mid: 0, treble: 2 })).toEqual(now);
    expect(now.brightness).toBe(1);
  });
});

describe("particlesPointDiameter", () => {
  it("is the resting width at average bass and pulses with it between its limits", () => {
    expect(particlesPointDiameter(AVERAGE_AUDIO)).toBe(PARTICLES_POINT_DIAMETER_M);
    expect(particlesPointDiameter({ ...AVERAGE_AUDIO, bass: 1000 })).toBeCloseTo(PARTICLES_POINT_DIAMETER_M * MAX_PULSE_SCALE);
    expect(particlesPointDiameter({ ...AVERAGE_AUDIO, bass: 0 })).toBeCloseTo(PARTICLES_POINT_DIAMETER_M * MIN_PULSE_SCALE);
  });
});

describe("the shader chunk", () => {
  it("declares the function the swarm shader calls", () => {
    expect(PARTICLES_GLSL).toContain("vec4 particlesFormation(PointSeeds seeds, float clock)");
  });
});
