import { describe, expect, it } from "vitest";
import type { Surface } from "../src/web/room/surfaces";
import {
  LANDING_GLSL,
  SPLASH_DEPTH_M,
  SPLASH_FLASH_GAIN,
  SPLASH_FLASH_GROWTH,
  SPLASH_HIDE_SLACK_M,
  SPLASH_SPREAD_M,
  distanceInFront,
  hidingSlack,
  landAmount,
  landPoint,
  landingTouched,
  splashGain,
  splashGrowth,
} from "../src/web/scenes/swarmLanding";

type Vector = readonly [number, number, number];

const FLOOR: Surface = { centre: [0, 0, 0], normal: [0, 1, 0], across: [1, 0, 0], up: [0, 0, 1], halfAcross: 2, halfUp: 2 };
const TABLE: Surface = { centre: [0, 0.75, -1], normal: [0, 1, 0], across: [1, 0, 0], up: [0, 0, 1], halfAcross: 0.6, halfUp: 0.3 };
const WALL: Surface = { centre: [0, 1.25, -2], normal: [0, 0, 1], across: [1, 0, 0], up: [0, 1, 0], halfAcross: 2, halfUp: 1.25 };

function expectVector(actual: Vector, expected: Vector) {
  actual.forEach((value, axis) => expect(value).toBeCloseTo(expected[axis]));
}

describe("distanceInFront", () => {
  it("is how far the place is on the room side of the surface", () => {
    expect(distanceInFront([0.5, 1.2, 0.5], FLOOR)).toBeCloseTo(1.2);
    expect(distanceInFront([1, 1, -0.5], WALL)).toBeCloseTo(1.5);
  });

  it("is negative behind the surface", () => {
    expect(distanceInFront([0.5, -0.3, 0.5], FLOOR)).toBeCloseTo(-0.3);
    expect(distanceInFront([1, 1, -2.4], WALL)).toBeCloseTo(-0.4);
  });

  it("is nothing when the place's foot on the plane is outside the rectangle", () => {
    expect(distanceInFront([2.5, -0.3, 0], FLOOR)).toBeNull();
    expect(distanceInFront([0, -0.3, -2.5], FLOOR)).toBeNull();
    expect(distanceInFront([0, 3, -2.4], WALL)).toBeNull();
    expect(distanceInFront([0.7, 0.5, -1], TABLE)).toBeNull();
  });

  it("counts under a table as behind the table", () => {
    expect(distanceInFront([0.2, 0.25, -1.1], TABLE)).toBeCloseTo(-0.5);
  });
});

describe("landPoint", () => {
  const room = [FLOOR, WALL, TABLE];

  it("leaves a point in front of every surface where it is, fully shown", () => {
    const place: Vector = [0.4, 1.3, 0.2];
    expect(landPoint(place, room, 0.3, 1)).toEqual({ place, shown: 1, flash: 0 });
  });

  it("leaves a point beside a table alone, however low it is", () => {
    const place: Vector = [1, 0.2, -1];
    expect(landPoint(place, room, 0.3, 1)).toEqual({ place, shown: 1, flash: 0 });
  });

  it("does not show a point deeper behind a surface than the splash band", () => {
    expect(landPoint([0.5, -SPLASH_DEPTH_M * 2, 0.5], room, 0.3, 1)).toMatchObject({ shown: 0, flash: 0 });
    expect(landPoint([0, 0.3, -1], room, 0.3, 1)).toMatchObject({ shown: 0, flash: 0 });
    expect(landPoint([0, 1, -2.5], room, 0.3, 1)).toMatchObject({ shown: 0, flash: 0 });
  });

  it("draws a point in the band on the surface itself, at its brightest just as it crosses", () => {
    const justUnder = landPoint([0.5, -1e-6, 0.5], [FLOOR], 0, 1);
    expectVector(justUnder.place, [0.5, 0, 0.5]);
    expect(justUnder.shown).toBeCloseTo(1);
    expect(justUnder.flash).toBeCloseTo(1);
  });

  it("spreads the splash over the surface in the point's own direction as it goes deeper", () => {
    const halfway = -SPLASH_DEPTH_M / 2;
    const alongAcross = landPoint([0.5, halfway, 0.5], [FLOOR], 0, 1);
    expectVector(alongAcross.place, [0.5 + SPLASH_SPREAD_M / 2, 0, 0.5]);
    const alongUp = landPoint([0.5, halfway, 0.5], [FLOOR], 0.25, 1);
    expectVector(alongUp.place, [0.5, 0, 0.5 + SPLASH_SPREAD_M / 2]);
    const backwards = landPoint([0.5, halfway, 0.5], [FLOOR], 0.5, 1);
    expectVector(backwards.place, [0.5 - SPLASH_SPREAD_M / 2, 0, 0.5]);
    // On a wall the splash stays on the wall.
    const onWall = landPoint([0.3, 1, -2 - SPLASH_DEPTH_M / 2], [WALL], 0.25, 1);
    expectVector(onWall.place, [0.3, 1 + SPLASH_SPREAD_M / 2, -2]);
  });

  it("fades the splash to nothing at the far edge of the band, where a deeper point is not shown either", () => {
    const halfway = landPoint([0.5, -SPLASH_DEPTH_M / 2, 0.5], [FLOOR], 0, 1);
    expect(halfway.shown).toBeCloseTo(0.5);
    expect(halfway.flash).toBeCloseTo(0.5);
    const nearlyOut = landPoint([0.5, -SPLASH_DEPTH_M * 0.999, 0.5], [FLOOR], 0, 1);
    expect(nearlyOut.shown).toBeCloseTo(0, 2);
    expect(nearlyOut.flash).toBeCloseTo(0, 2);
  });

  it("uses the surface the point is least far behind", () => {
    // Just under the table top, and so a long way above the floor: the table's splash.
    const underTable = landPoint([0, 0.75 - SPLASH_DEPTH_M / 2, -1], [FLOOR, TABLE], 0, 1);
    expect(underTable.place[1]).toBeCloseTo(0.75);
    expect(underTable.flash).toBeCloseTo(0.5);
    // Under the floor and under the table both: the floor is nearer.
    const underFloor = landPoint([0, -SPLASH_DEPTH_M / 2, -1], [TABLE, FLOOR], 0, 1);
    expect(underFloor.place[1]).toBeCloseTo(0);
    expect(underFloor.flash).toBeCloseTo(0.5);
    // Where two surfaces overlap, behind one by less than it is under the other.
    const wideFloor: Surface = { ...FLOOR, halfAcross: 5, halfUp: 5 };
    const deepWall: Surface = { ...WALL, halfUp: 3 };
    const corner = landPoint([0, -1, -2.05], [wideFloor, deepWall], 0, 1);
    expect(corner.place[2]).toBeCloseTo(-2);
  });

  it("returns the place untouched and fully shown when the landing amount is 0", () => {
    for (const place of [[0.5, -1, 0.5], [0.5, -0.05, 0.5], [0, 1, -3]] as Vector[]) {
      expect(landPoint(place, room, 0.3, 0)).toEqual({ place, shown: 1, flash: 0 });
    }
  });

  it("dims hidden points and scales splashes by the landing amount in between", () => {
    expect(landPoint([0.5, -1, 0.5], [FLOOR], 0, 0.25)).toEqual({ place: [0.5, -1, 0.5], shown: 0.75, flash: 0 });
    const halfLanded = landPoint([0.5, -SPLASH_DEPTH_M / 2, 0.5], [FLOOR], 0, 0.5);
    expectVector(halfLanded.place, [0.5 + SPLASH_SPREAD_M / 4, -SPLASH_DEPTH_M / 4, 0.5]);
    expect(halfLanded.shown).toBeCloseTo(0.75);
    expect(halfLanded.flash).toBeCloseTo(0.25);
  });

  it("has nothing to land on with no surfaces", () => {
    expect(landPoint([0, -5, 0], [], 0.3, 1)).toEqual({ place: [0, -5, 0], shown: 1, flash: 0 });
  });
});

describe("landingTouched", () => {
  it("is true for a splashing or hidden point and false for one the room has left alone", () => {
    expect(landingTouched({ shown: 1, flash: 0 })).toBe(false);
    expect(landingTouched({ shown: 1, flash: 1 })).toBe(true);
    expect(landingTouched({ shown: 0.5, flash: 0.5 })).toBe(true);
    expect(landingTouched({ shown: 0, flash: 0 })).toBe(true);
  });
});

describe("hidingSlack", () => {
  it("takes a splash to be a little nearer than the surface it is drawn on, so that surface's own depth does not hide it", () => {
    expect(hidingSlack({ flash: 1 })).toBe(SPLASH_HIDE_SLACK_M);
    expect(hidingSlack({ flash: 0.01 })).toBe(SPLASH_HIDE_SLACK_M);
    expect(SPLASH_HIDE_SLACK_M).toBeGreaterThan(0);
  });

  it("gives no slack to a point that is not splashing: it is hidden as any point is", () => {
    expect(hidingSlack({ flash: 0 })).toBe(0);
  });
});

describe("splashGain and splashGrowth", () => {
  it("leave a point that is not splashing as it was", () => {
    expect(splashGain(0)).toBe(1);
    expect(splashGrowth(0)).toBe(1);
  });

  it("make a point brighter and larger at the moment it crosses", () => {
    expect(splashGain(1)).toBe(1 + SPLASH_FLASH_GAIN);
    expect(splashGrowth(1)).toBe(1 + SPLASH_FLASH_GROWTH);
    expect(splashGain(0.5)).toBeGreaterThan(1);
    expect(splashGain(0.5)).toBeLessThan(splashGain(1));
  });
});

describe("landAmount", () => {
  it("is the room amount when landing is on and there are surfaces", () => {
    expect(landAmount(1, true, 3)).toBe(1);
    expect(landAmount(0.4, true, 1)).toBe(0.4);
    expect(landAmount(0, true, 3)).toBe(0);
  });

  it("is 0 with landing off or with no surfaces, however much of the room shows", () => {
    expect(landAmount(1, false, 3)).toBe(0);
    expect(landAmount(1, true, 0)).toBe(0);
  });
});

describe("LANDING_GLSL", () => {
  it("is written with the twin's constants", () => {
    expect(LANDING_GLSL).toContain(`SPLASH_DEPTH_M = ${SPLASH_DEPTH_M}`);
    expect(LANDING_GLSL).toContain(`SPLASH_SPREAD_M = ${SPLASH_SPREAD_M}`);
    expect(LANDING_GLSL).toContain("const int MAX_SURFACES = 16;");
    expect(LANDING_GLSL).toContain(`landing.flash > 0.0 ? ${SPLASH_HIDE_SLACK_M} : 0.0`);
  });

  it("does no work at all while the landing amount is 0", () => {
    const body = LANDING_GLSL.slice(LANDING_GLSL.indexOf("Landing landPoint("));
    expect(body.indexOf("if (landAmount <= 0.0) return")).toBeGreaterThan(-1);
    expect(body.indexOf("if (landAmount <= 0.0) return")).toBeLessThan(body.indexOf("for ("));
  });
});
