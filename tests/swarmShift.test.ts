import { describe, expect, it } from "vitest";
import {
  SHIFT_GLSL,
  SHIFT_SECONDS,
  STAGGER_SHARE,
  advanceShift,
  isShifting,
  pointShiftShare,
  requestShift,
  settledAt,
  shiftEase,
  type ShiftState,
} from "../src/web/scenes/swarmShift";

const HALF = SHIFT_SECONDS / 2;

describe("settledAt", () => {
  it("is a finished shift from a formation to itself", () => {
    expect(settledAt("orb")).toEqual({ from: "orb", to: "orb", progress: 1, waiting: null });
    expect(isShifting(settledAt("orb"))).toBe(false);
  });
});

describe("requestShift", () => {
  it("starts a shift from the formation showing to the one asked for", () => {
    const state = requestShift(settledAt("orb"), "vortex");
    expect(state).toEqual({ from: "orb", to: "vortex", progress: 0, waiting: null });
    expect(isShifting(state)).toBe(true);
  });

  it("ignores a request for the formation already showing", () => {
    expect(requestShift(settledAt("orb"), "orb")).toEqual(settledAt("orb"));
  });

  it("makes a request during a shift wait, without disturbing the shift", () => {
    const shifting = advanceShift(requestShift(settledAt("orb"), "vortex"), HALF);
    expect(requestShift(shifting, "fountain")).toEqual({ ...shifting, waiting: "fountain" });
  });

  it("keeps only the latest waiting request", () => {
    const shifting = requestShift(settledAt("orb"), "vortex");
    const state = requestShift(requestShift(shifting, "fountain"), "particles");
    expect(state.waiting).toBe("particles");
  });

  it("drops the waiting request when the formation being shifted to is asked for again", () => {
    const waiting = requestShift(requestShift(settledAt("orb"), "vortex"), "fountain");
    expect(requestShift(waiting, "vortex").waiting).toBeNull();
  });
});

describe("advanceShift", () => {
  it("takes two seconds", () => {
    expect(SHIFT_SECONDS).toBe(2);
    const shifting = requestShift(settledAt("orb"), "vortex");
    expect(advanceShift(shifting, HALF).progress).toBeCloseTo(0.5);
    expect(advanceShift(advanceShift(shifting, HALF), HALF)).toEqual(settledAt("vortex"));
  });

  it("stays settled while nothing is asked for", () => {
    expect(advanceShift(settledAt("orb"), 10)).toEqual(settledAt("orb"));
  });

  it("starts the waiting shift from the beginning when the running one ends", () => {
    const waiting = requestShift(requestShift(settledAt("orb"), "vortex"), "fountain");
    // Time left over from a long frame is dropped, so the next shift is seen from its start.
    expect(advanceShift(waiting, 60)).toEqual({ from: "vortex", to: "fountain", progress: 0, waiting: null });
  });

  it("never overshoots on a long frame, and ignores time that runs backwards or is not a number", () => {
    const shifting: ShiftState = requestShift(settledAt("orb"), "vortex");
    expect(advanceShift(shifting, 60)).toEqual(settledAt("vortex"));
    expect(advanceShift(shifting, -1)).toEqual(shifting);
    expect(advanceShift(shifting, Number.NaN)).toEqual(shifting);
  });
});

describe("shiftEase", () => {
  it("starts and ends at rest", () => {
    expect(shiftEase(0)).toBe(0);
    expect(shiftEase(1)).toBe(1);
    expect(shiftEase(0.5)).toBeCloseTo(0.5);
    expect(shiftEase(0.01)).toBeLessThan(0.01);
    expect(shiftEase(-1)).toBe(0);
    expect(shiftEase(2)).toBe(1);
  });
});

describe("pointShiftShare", () => {
  it("has every point at its old place when the shift starts and at its new one when it ends", () => {
    for (const stagger of [0, 0.3, 0.999]) {
      expect(pointShiftShare(0, stagger)).toBe(0);
      expect(pointShiftShare(1, stagger)).toBe(1);
    }
  });

  it("sets points off at different moments, so the swarm reads as a flock and not a slide", () => {
    expect(pointShiftShare(0.4, 0)).toBeGreaterThan(pointShiftShare(0.4, 0.5));
    expect(pointShiftShare(0.4, 0.5)).toBeGreaterThan(pointShiftShare(0.4, 1));
    // The last point to leave has not moved when the first is well on its way.
    expect(pointShiftShare(STAGGER_SHARE, 1)).toBe(0);
    expect(pointShiftShare(STAGGER_SHARE, 0)).toBeGreaterThan(0.1);
  });

  it("never goes backwards as the shift goes on", () => {
    for (const stagger of [0, 0.5, 1]) {
      let previous = 0;
      for (let step = 0; step <= 100; step++) {
        const share = pointShiftShare(step / 100, stagger);
        expect(share).toBeGreaterThanOrEqual(previous);
        previous = share;
      }
    }
  });
});

describe("the shader chunk", () => {
  it("declares the function the swarm shader calls", () => {
    expect(SHIFT_GLSL).toContain("float pointShiftShare(float progress, float stagger)");
  });
});
