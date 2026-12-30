import { describe, expect, it } from "vitest";
import { TIME_WRAP_SECONDS } from "../src/web/scenes/formations/shared";
import {
  MAX_POINT_SCALE,
  MAX_TWINKLE_GAIN,
  MIN_POINT_SCALE,
  SWARM_LOOK_GLSL,
  TWINKLE_SECONDS,
  pointScale,
  twinkle,
  twinkleStrength,
} from "../src/web/scenes/swarmLook";

const COUNT = 20_000;
/** Seeds as even over 0..1 as the swarm's own. */
const SEEDS = Array.from({ length: COUNT }, (_unused, point) => (point + 0.5) / COUNT);

describe("pointScale", () => {
  const scales = SEEDS.map(pointScale);

  it("stays between its limits", () => {
    expect(Math.min(...scales)).toBeGreaterThanOrEqual(MIN_POINT_SCALE);
    expect(Math.max(...scales)).toBeLessThanOrEqual(MAX_POINT_SCALE);
    expect(pointScale(0)).toBe(MIN_POINT_SCALE);
    expect(pointScale(1)).toBe(MAX_POINT_SCALE);
  });

  it("keeps the average width of a point where it was", () => {
    const mean = scales.reduce((sum, scale) => sum + scale, 0) / COUNT;
    expect(mean).toBeGreaterThan(0.95);
    expect(mean).toBeLessThan(1.05);
  });

  it("adds about a third more light than points all of one size: light goes by area, not width", () => {
    // Known and left for the headset pass to settle: the same average width, spread this
    // unevenly, covers more of the picture. If this number moves, the swarm's brightness has.
    const meanArea = scales.reduce((sum, scale) => sum + scale * scale, 0) / COUNT;
    expect(meanArea).toBeGreaterThan(1.3);
    expect(meanArea).toBeLessThan(1.42);
  });

  it("makes most points small and a few large", () => {
    const small = scales.filter((scale) => scale < 1).length / COUNT;
    const large = scales.filter((scale) => scale > 2).length / COUNT;
    expect(small).toBeGreaterThan(0.6);
    expect(large).toBeGreaterThan(0.03);
    expect(large).toBeLessThan(0.15);
    expect(MAX_POINT_SCALE / MIN_POINT_SCALE).toBeGreaterThan(3);
  });

  it("grows with the seed, so a point's size is its own and never changes", () => {
    expect(pointScale(0.9)).toBeGreaterThan(pointScale(0.5));
    expect(pointScale(0.37)).toBe(pointScale(0.37));
  });
});

describe("twinkleStrength", () => {
  it("is nothing up to average treble, so nothing flashes in silence, which reads as average", () => {
    expect(twinkleStrength(0)).toBe(0);
    expect(twinkleStrength(1)).toBe(0);
  });

  it("grows with treble above its average and is full from twice the average", () => {
    expect(twinkleStrength(1.5)).toBeGreaterThan(twinkleStrength(1.2));
    expect(twinkleStrength(2)).toBe(1);
    expect(twinkleStrength(50)).toBe(1);
  });

  it("is nothing for a treble level that is not a number", () => {
    expect(twinkleStrength(Number.NaN)).toBe(0);
  });
});

describe("twinkle", () => {
  const moments = Array.from({ length: 200 }, (_unused, step) => (step * TWINKLE_SECONDS) / 200);

  it("is exactly 1 at zero treble, for every point at every moment", () => {
    for (const seed of [0, 0.3, 0.77]) {
      for (const clock of moments) expect(twinkle(seed, clock, 0)).toBe(1);
    }
  });

  it("never dims a point, and is bounded above however much treble there is", () => {
    for (const treble of [1.2, 2, 1000]) {
      for (const seed of [0, 0.3, 0.77]) {
        for (const clock of moments) {
          expect(twinkle(seed, clock, treble)).toBeGreaterThanOrEqual(1);
          expect(twinkle(seed, clock, treble)).toBeLessThanOrEqual(1 + MAX_TWINKLE_GAIN);
        }
      }
    }
  });

  it("flashes a point once in each of its cycles and leaves it alone in between", () => {
    const through = moments.map((clock) => twinkle(0.25, clock, 2));
    expect(Math.max(...through)).toBeGreaterThan(1 + MAX_TWINKLE_GAIN * 0.9);
    expect(through.filter((value) => value === 1).length).toBeGreaterThan(moments.length / 2);
  });

  it("gives each point its own moment to flash", () => {
    const flashingAt = (seed: number) => moments.find((clock) => twinkle(seed, clock, 2) > 2);
    expect(flashingAt(0.1)).not.toBe(flashingAt(0.6));
  });

  it("flashes more points, and brighter, with more treble", () => {
    const at = (treble: number) => SEEDS.slice(0, 2000).map((_seed, point) => twinkle(point / 2000, 3, treble));
    const flashing = (values: number[]) => values.filter((value) => value > 1).length;
    expect(flashing(at(2))).toBeGreaterThan(flashing(at(1.3)));
    expect(flashing(at(1.3))).toBeGreaterThan(0);
    expect(Math.max(...at(2))).toBeGreaterThan(Math.max(...at(1.3)));
  });

  it("is the same before and after the shader's clock starts again", () => {
    expect(twinkle(0.4, TIME_WRAP_SECONDS + 2, 1.8)).toBeCloseTo(twinkle(0.4, 2, 1.8), 6);
  });
});

describe("the shader chunk", () => {
  it("declares the functions the swarm shader calls", () => {
    expect(SWARM_LOOK_GLSL).toContain("float pointScale(float sizeSeed)");
    expect(SWARM_LOOK_GLSL).toContain("float twinkle(float twinkleSeed, float clock)");
  });
});
