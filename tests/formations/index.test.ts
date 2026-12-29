import { describe, expect, it } from "vitest";
import { FORMATIONS, formationIndex } from "../../src/web/scenes/formations/index";
import { createSwarmSeeds, seedsOfPoint } from "../../src/web/scenes/formations/seeds";
import { RESTING_EXTRAS, TIME_WRAP_SECONDS } from "../../src/web/scenes/formations/shared";
import { AVERAGE_AUDIO } from "../../src/web/scenes/swarmMotion";
import { FORMATION_NAMES } from "../../src/web/scenes/types";

const COUNT = 600;
const SEEDS = createSwarmSeeds({ count: COUNT, tilesAcross: 4, tilesDown: 2, seed: 21 });
const points = Array.from({ length: COUNT }, (_unused, point) => seedsOfPoint(SEEDS, point));
const LOUD = { bass: 50, mid: 50, treble: 50 };
const SILENT = { bass: 0, mid: 0, treble: 0 };
const NOISY = { ...RESTING_EXTRAS, wave: (along: number) => Math.sin(along * 40), heldSeconds: 0.2 };
/** Further than this from the floor under the viewer is outside any room the swarm is meant for. */
const FURTHEST_M = 8;

describe.each(FORMATION_NAMES)("the %s formation", (name) => {
  const formation = FORMATIONS[name];

  it("has a shader chunk declaring the function the swarm shader calls it by", () => {
    expect(formation.glsl).toContain(`vec4 ${name}Formation(PointSeeds seeds, float clock)`);
  });

  it("keeps every point in reach and its brightness within 0..1, whatever the music does", () => {
    for (const audio of [AVERAGE_AUDIO, LOUD, SILENT]) {
      for (const clock of [0, 1.7, 333.3, TIME_WRAP_SECONDS - 0.01]) {
        for (const seeds of points) {
          const { x, y, z, brightness } = formation.position(seeds, clock, audio, NOISY);
          expect(Math.hypot(x, y, z)).toBeLessThan(FURTHEST_M);
          expect(brightness).toBeGreaterThanOrEqual(0);
          expect(brightness).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("puts a point in the same place every time it is asked", () => {
    const first = formation.position(points[5], 12.5, AVERAGE_AUDIO, NOISY);
    expect(formation.position(points[5], 12.5, AVERAGE_AUDIO, NOISY)).toEqual(first);
  });

  it("is in the same place before and after the shader's clock starts again", () => {
    for (const seeds of points.slice(0, 50)) {
      const before = formation.position(seeds, 3, AVERAGE_AUDIO, NOISY);
      const after = formation.position(seeds, TIME_WRAP_SECONDS + 3, AVERAGE_AUDIO, NOISY);
      expect(after.x).toBeCloseTo(before.x, 6);
      expect(after.y).toBeCloseTo(before.y, 6);
      expect(after.z).toBeCloseTo(before.z, 6);
      expect(after.brightness).toBeCloseTo(before.brightness, 6);
    }
  });

  it("draws its points at a sensible width whatever the bass", () => {
    for (const audio of [AVERAGE_AUDIO, LOUD, SILENT]) {
      expect(formation.pointDiameter(audio)).toBeGreaterThan(0.005);
      expect(formation.pointDiameter(audio)).toBeLessThan(0.1);
    }
  });

  it("has its centre within the formation's reach", () => {
    expect(Math.hypot(...formation.centre(RESTING_EXTRAS.headHeight))).toBeLessThan(FURTHEST_M);
  });
});

describe("formationIndex", () => {
  it("numbers the formations in the order they are named", () => {
    expect(FORMATION_NAMES.map(formationIndex)).toEqual(FORMATION_NAMES.map((_name, index) => index));
  });
});
