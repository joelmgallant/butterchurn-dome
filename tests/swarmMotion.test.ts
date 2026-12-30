import { describe, expect, it } from "vitest";
import { TIME_WRAP_SECONDS } from "../src/web/scenes/formations/shared";
import {
  DRIFT_REACH_M,
  MAX_DRIFT_SPEED,
  MIN_DRIFT_SPEED,
  RIPPLE_PUSH_M,
  RIPPLE_SECONDS,
  RIPPLE_SPEED_M_S,
  RIPPLE_WIDTH_M,
  SWARM_MOTION_GLSL,
  driftOffset,
  driftSpeed,
  ripplePush,
  rippleStrength,
} from "../src/web/scenes/swarmMotion";

const PLACES = [
  { x: 0, y: 1.6, z: -2 },
  { x: 3.1, y: 0.2, z: 4.4 },
  { x: -5, y: 6, z: 0.3 },
];

describe("driftOffset", () => {
  it("carries a point a few centimetres at most, on every axis, wherever and whenever", () => {
    expect(DRIFT_REACH_M).toBeGreaterThan(0.01);
    expect(DRIFT_REACH_M).toBeLessThan(0.1);
    for (const place of PLACES) {
      for (let clock = 0; clock < 200; clock += 0.73) {
        const { x, y, z } = driftOffset(place, clock);
        for (const along of [x, y, z]) expect(Math.abs(along)).toBeLessThanOrEqual(DRIFT_REACH_M + 1e-12);
      }
    }
  });

  it("moves: a point is not where it was a few seconds ago", () => {
    const before = driftOffset(PLACES[0], 10);
    const after = driftOffset(PLACES[0], 13);
    expect(Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z)).toBeGreaterThan(0.01);
  });

  it("is continuous in time: a frame later the point has barely moved", () => {
    for (const place of PLACES) {
      for (const clock of [0, 7.7, 1234.5]) {
        const now = driftOffset(place, clock);
        const next = driftOffset(place, clock + 1 / 90);
        expect(Math.hypot(next.x - now.x, next.y - now.y, next.z - now.z)).toBeLessThan(0.002);
      }
    }
  });

  it("swirls: neighbours move together, and points far apart do not", () => {
    const here = driftOffset({ x: 1, y: 1, z: 1 }, 5);
    const near = driftOffset({ x: 1.01, y: 1, z: 1.01 }, 5);
    const far = driftOffset({ x: 2.5, y: 2.2, z: -0.5 }, 5);
    expect(Math.hypot(near.x - here.x, near.y - here.y, near.z - here.z)).toBeLessThan(0.005);
    expect(Math.hypot(far.x - here.x, far.y - here.y, far.z - here.z)).toBeGreaterThan(0.01);
  });

  it("is the same before and after the drift clock starts again", () => {
    const before = driftOffset(PLACES[1], 4);
    const after = driftOffset(PLACES[1], TIME_WRAP_SECONDS + 4);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    expect(after.z).toBeCloseTo(before.z, 6);
  });
});

describe("driftSpeed", () => {
  it("is 1 at average mids and follows them between its limits", () => {
    expect(driftSpeed(1)).toBe(1);
    expect(driftSpeed(1.5)).toBeGreaterThan(driftSpeed(1));
    expect(driftSpeed(100)).toBe(MAX_DRIFT_SPEED);
  });

  it("never stops, so the swarm is calm in silence and not frozen", () => {
    expect(driftSpeed(0)).toBe(MIN_DRIFT_SPEED);
    expect(MIN_DRIFT_SPEED).toBeGreaterThan(0);
    expect(driftSpeed(Number.NaN)).toBe(1);
  });
});

describe("rippleStrength", () => {
  const arrivalAt = (distance: number) => distance / RIPPLE_SPEED_M_S;

  it("is zero before the wave arrives", () => {
    expect(rippleStrength(2, 0)).toBe(0);
    expect(rippleStrength(2, arrivalAt(2 - RIPPLE_WIDTH_M) - 0.01)).toBe(0);
  });

  it("is strongest as the wave passes", () => {
    const passing = rippleStrength(1.5, arrivalAt(1.5));
    expect(passing).toBeGreaterThan(0.2);
    expect(passing).toBeGreaterThan(rippleStrength(1.5, arrivalAt(1.5) - 0.08));
    expect(passing).toBeGreaterThan(rippleStrength(1.5, arrivalAt(1.5) + 0.08));
  });

  it("is zero after the wave has passed", () => {
    expect(rippleStrength(1, arrivalAt(1 + RIPPLE_WIDTH_M) + 0.01)).toBe(0);
  });

  it("dies away over about a second, and is nothing from then on", () => {
    expect(RIPPLE_SECONDS).toBeGreaterThanOrEqual(0.7);
    expect(RIPPLE_SECONDS).toBeLessThanOrEqual(1.5);
    const early = rippleStrength(0.3, arrivalAt(0.3));
    const late = rippleStrength(RIPPLE_SPEED_M_S * 0.8 * RIPPLE_SECONDS, 0.8 * RIPPLE_SECONDS);
    expect(late).toBeLessThan(early);
    expect(late).toBeGreaterThan(0);
    for (const distance of [0, 1, 3, 6]) {
      expect(rippleStrength(distance, RIPPLE_SECONDS)).toBe(0);
      expect(rippleStrength(distance, 99)).toBe(0);
    }
  });

  it("stays within 0..1, and is nothing for a wave that has not started", () => {
    for (let distance = 0; distance < 6; distance += 0.37) {
      for (let age = 0; age < 1.2; age += 0.05) {
        expect(rippleStrength(distance, age)).toBeGreaterThanOrEqual(0);
        expect(rippleStrength(distance, age)).toBeLessThanOrEqual(1);
      }
    }
    expect(rippleStrength(0, -1)).toBe(0);
  });
});

describe("a ripple's first moments", () => {
  it("starts from nothing, so the points near the centre are not thrown outward on the frame of the beat", () => {
    for (const distance of [0, 0.1, 0.3, 0.49]) expect(rippleStrength(distance, 0)).toBe(0);
    // A frame in at 72 frames a second, it has barely begun.
    expect(rippleStrength(0.1, 1 / 72)).toBeLessThan(0.2);
  });

  it("grows smoothly to its full strength within a tenth of a second", () => {
    const ages = [0, 0.02, 0.04, 0.06, 0.08, 0.1];
    const atTheCrest = ages.map((age) => rippleStrength(RIPPLE_SPEED_M_S * age, age));
    for (let step = 1; step < ages.length; step++) expect(atTheCrest[step]).toBeGreaterThan(atTheCrest[step - 1]);
    const dyingAway = (1 - 0.1 / RIPPLE_SECONDS) ** 2;
    expect(atTheCrest[atTheCrest.length - 1]).toBeCloseTo(dyingAway);
  });
});

describe("ripplePush", () => {
  const CENTRE: [number, number, number] = [0, 1.2, -1.5];
  const SPENT = RIPPLE_SECONDS;

  it("pushes a point outward from the swarm's centre, by a few centimetres", () => {
    const place = { x: 0, y: 1.2, z: -3 };
    const push = ripplePush(place, CENTRE, [1.5 / RIPPLE_SPEED_M_S, SPENT]);
    expect(push.x).toBeCloseTo(0);
    expect(push.y).toBeCloseTo(0);
    expect(push.z).toBeLessThan(-0.01);
    expect(Math.abs(push.z)).toBeLessThanOrEqual(RIPPLE_PUSH_M);
  });

  it("does nothing with no wave on its way", () => {
    const { x, y, z } = ripplePush(PLACES[0], CENTRE, [SPENT, SPENT]);
    expect(Math.hypot(x, y, z)).toBe(0);
  });

  it("adds a second wave still travelling to the newest one", () => {
    const place = { x: 2, y: 1.2, z: -1.5 };
    const older = ripplePush(place, CENTRE, [SPENT, 2 / RIPPLE_SPEED_M_S]);
    const newer = ripplePush(place, CENTRE, [2 / RIPPLE_SPEED_M_S - 0.05, SPENT]);
    const both = ripplePush(place, CENTRE, [2 / RIPPLE_SPEED_M_S - 0.05, 2 / RIPPLE_SPEED_M_S]);
    expect(older.x).toBeGreaterThan(0);
    expect(both.x).toBeCloseTo(older.x + newer.x);
  });

  it("leaves a point at the very centre where it is: there is no outward there", () => {
    expect(ripplePush({ x: 0, y: 1.2, z: -1.5 }, CENTRE, [0.01, SPENT])).toEqual({ x: 0, y: 0, z: 0 });
  });
});

describe("the shader chunk", () => {
  it("declares the functions the swarm shader calls", () => {
    expect(SWARM_MOTION_GLSL).toContain("vec3 driftOffset(vec3 place)");
    expect(SWARM_MOTION_GLSL).toContain("vec3 ripplePush(vec3 place)");
  });
});
