import { describe, expect, it } from "vitest";
import {
  MAX_STREAK_DIAMETERS,
  STREAK_FRAGMENT_GLSL,
  STREAK_SECONDS,
  STREAK_SLOW_DIAMETERS,
  STREAK_VERTEX_GLSL,
  appearedSince,
  earlierHeldSeconds,
  earlierShiftProgress,
  screenTravel,
  streak,
  streakDimming,
  streakShape,
  streaksDrawn,
} from "../src/web/scenes/swarmStreaks";
import { SHIFT_SECONDS } from "../src/web/scenes/swarmShift";

const DIAMETER = 10;

describe("streak", () => {
  it("leaves a point that is not moving a round dot", () => {
    expect(streak({ x: 0, y: 0 }, DIAMETER).stretch).toBe(1);
  });

  it("leaves a slow point a round dot too: only fast points streak", () => {
    const slow = STREAK_SLOW_DIAMETERS * DIAMETER;
    expect(streak({ x: slow * 0.9, y: 0 }, DIAMETER).stretch).toBe(1);
    expect(streak({ x: 0, y: -slow }, DIAMETER).stretch).toBe(1);
    expect(streak({ x: slow * 1.5, y: 0 }, DIAMETER).stretch).toBeGreaterThan(1);
  });

  it("grows with speed, with no step where the streak begins", () => {
    const slow = STREAK_SLOW_DIAMETERS * DIAMETER;
    expect(streak({ x: slow + 0.01, y: 0 }, DIAMETER).stretch).toBeCloseTo(1, 2);
    expect(streak({ x: slow + DIAMETER, y: 0 }, DIAMETER).stretch).toBeCloseTo(2);
    expect(streak({ x: slow + 2 * DIAMETER, y: 0 }, DIAMETER).stretch).toBeCloseTo(3);
  });

  it("caps how long a streak can be, however fast the point", () => {
    expect(streak({ x: 1e6, y: 0 }, DIAMETER).stretch).toBe(1 + MAX_STREAK_DIAMETERS);
    expect(streak({ x: -3e4, y: 4e4 }, DIAMETER).stretch).toBe(1 + MAX_STREAK_DIAMETERS);
    expect(MAX_STREAK_DIAMETERS).toBeLessThanOrEqual(6);
  });

  it("points along the direction of travel", () => {
    const { direction } = streak({ x: 30, y: 40 }, DIAMETER);
    expect(direction.x).toBeCloseTo(0.6);
    expect(direction.y).toBeCloseTo(0.8);
    const back = streak({ x: -50, y: 0 }, DIAMETER).direction;
    expect(back.x).toBeCloseTo(-1);
    expect(back.y).toBeCloseTo(0);
  });

  it("always gives a direction one unit long, even with nowhere to point", () => {
    for (const travel of [{ x: 0, y: 0 }, { x: 1e-12, y: 0 }, { x: 3, y: -4 }]) {
      const { direction } = streak(travel, DIAMETER);
      expect(Math.hypot(direction.x, direction.y)).toBeCloseTo(1);
    }
  });

  it("scales with the point: a big point needs to move further to streak", () => {
    expect(streak({ x: 12, y: 0 }, 10).stretch).toBeGreaterThan(1);
    expect(streak({ x: 12, y: 0 }, 40).stretch).toBe(1);
  });

  it("is a round dot for travel that is not a number, as for a point behind the viewer", () => {
    expect(streak({ x: Number.NaN, y: 0 }, DIAMETER).stretch).toBe(1);
  });

  it("looks back a moment, not a frame: long enough for a fast point to cover its own width", () => {
    expect(STREAK_SECONDS).toBeGreaterThan(1 / 90);
    expect(STREAK_SECONDS).toBeLessThanOrEqual(0.1);
  });
});

describe("screenTravel", () => {
  const VIEWPORT = { x: 1000, y: 800 };
  const clip = (x: number, y: number, w = 1) => ({ x, y, w });

  it("is how far the point moved across the view, in pixels, with up the screen as up", () => {
    // The view is two units of clip space across, so a tenth of a unit is a twentieth of it.
    expect(screenTravel(clip(0.1, 0), clip(0, 0), VIEWPORT)).toEqual({ x: 50, y: 0 });
    const travel = screenTravel(clip(0, 0.5), clip(0, 0.75), VIEWPORT);
    expect(travel.x).toBe(0);
    expect(travel.y).toBeCloseTo(-100);
  });

  it("divides by depth: the same move further away crosses fewer pixels", () => {
    expect(screenTravel(clip(0.4, 0, 4), clip(0, 0, 4), VIEWPORT).x).toBeCloseTo(50);
  });

  it("is nothing for a point that is, or was, behind the viewer: it has no place on the screen", () => {
    expect(screenTravel(clip(0.1, 0, -1), clip(0, 0), VIEWPORT)).toEqual({ x: 0, y: 0 });
    expect(screenTravel(clip(0.1, 0), clip(0, 0, 0), VIEWPORT)).toEqual({ x: 0, y: 0 });
  });
});

describe("earlierShiftProgress", () => {
  it("is how far the shift had got a moment earlier", () => {
    expect(earlierShiftProgress(0.5, true)).toBeCloseTo(0.5 - STREAK_SECONDS / SHIFT_SECONDS);
  });

  it("does not go back past the start of the shift", () => {
    expect(earlierShiftProgress(0, true)).toBe(0);
    expect(earlierShiftProgress(STREAK_SECONDS / SHIFT_SECONDS / 2, true)).toBe(0);
  });

  it("is settled when no shift is running, so the formation being left is not worked out", () => {
    expect(earlierShiftProgress(1, false)).toBe(1);
    expect(earlierShiftProgress(0.3, false)).toBe(1);
  });
});

describe("earlierHeldSeconds", () => {
  const FRAME = 1 / 72;

  it("is the hold itself while the hold is not changing", () => {
    expect(earlierHeldSeconds(0, 0, FRAME)).toBe(0);
    expect(earlierHeldSeconds(0.3, 0.3, FRAME)).toBe(0.3);
  });

  it("is a moment's less hold while the clock is being held, so a point that hangs has not moved", () => {
    // Held: the hold grows a second a second, and the formation's own clock stands still.
    const held = earlierHeldSeconds(0.1 + FRAME, 0.1, FRAME);
    expect(held).toBeCloseTo(0.1 + FRAME - STREAK_SECONDS);
    const clock = 50;
    expect(clock - STREAK_SECONDS - held).toBeCloseTo(clock - (0.1 + FRAME));
  });

  it("is more hold while the clock is catching up, so a point that hurries is seen to", () => {
    expect(earlierHeldSeconds(0.2 - FRAME, 0.2, FRAME)).toBeCloseTo(0.2 - FRAME + STREAK_SECONDS);
  });

  it("is never less than no hold at all", () => {
    expect(earlierHeldSeconds(FRAME, 0, FRAME)).toBe(0);
  });

  it("is the hold itself on a frame with no usable time", () => {
    expect(earlierHeldSeconds(0.2, 0.1, 0)).toBe(0.2);
    expect(earlierHeldSeconds(0.2, 0.1, Number.NaN)).toBe(0.2);
  });
});

describe("appearedSince", () => {
  it("is true of a point that was not showing a moment earlier: it came from nowhere, not from where it was", () => {
    // A fountain point back at the base at full brightness, an instant after it faded out where it landed.
    expect(appearedSince(1, 0.1)).toBe(true);
    expect(appearedSince(1, 0)).toBe(true);
  });

  it("is false of a point that was showing then, brighter or dimmer", () => {
    expect(appearedSince(1, 1)).toBe(false);
    expect(appearedSince(0.6, 0.9)).toBe(false);
    expect(appearedSince(0.9, 0.6)).toBe(false);
    expect(appearedSince(0, 0)).toBe(false);
  });
});

describe("streaksDrawn", () => {
  it("draws streaks when asked, and never when not", () => {
    expect(streaksDrawn(true)).toBe(true);
    expect(streaksDrawn(false)).toBe(false);
  });
});

describe("streakShape", () => {
  const ALONG_X = { x: 1, y: 0 };
  /** The middle of the point's square is (0.5, 0.5); this is a spot offset from it, in squares. */
  const spot = (acrossRight: number, up: number) => ({ x: 0.5 + acrossRight, y: 0.5 - up });

  it("is the round dot's own measure when the point is not stretched: distance from the middle", () => {
    expect(streakShape(spot(0, 0), ALONG_X, 1)).toBe(0);
    expect(streakShape(spot(0.5, 0), ALONG_X, 1)).toBeCloseTo(1);
    expect(streakShape(spot(0, 0.25), ALONG_X, 1)).toBeCloseTo(0.5);
    expect(streakShape(spot(0.3, 0.4), { x: 0.6, y: 0.8 }, 1)).toBeCloseTo(1);
  });

  it("is zero all along the middle line of a streak, and rounds off at its ends", () => {
    // Stretched three times, the square is three dots wide: the line runs one dot either side.
    expect(streakShape(spot(0.2, 0), ALONG_X, 3)).toBe(0);
    expect(streakShape(spot(-0.3, 0), ALONG_X, 3)).toBe(0);
    expect(streakShape(spot(0.5, 0), ALONG_X, 3)).toBeCloseTo(1);
  });

  it("is as wide across as the dot it was stretched from", () => {
    expect(streakShape(spot(0, 0.5 / 3), ALONG_X, 3)).toBeCloseTo(1);
    expect(streakShape(spot(0.2, 0.5 / 3), ALONG_X, 3)).toBeCloseTo(1);
    expect(streakShape(spot(0, 0.4), ALONG_X, 3)).toBeGreaterThan(1);
  });

  it("lies along the direction of travel, with up the screen as up", () => {
    const upwards = { x: 0, y: 1 };
    expect(streakShape(spot(0, 0.3), upwards, 3)).toBe(0);
    expect(streakShape(spot(0.3, 0), upwards, 3)).toBeGreaterThan(1);
  });
});

describe("streakDimming", () => {
  it("leaves a round dot at full brightness", () => {
    expect(streakDimming(1)).toBe(1);
  });

  it("dims a streak by how much more of the picture it covers, so it adds no more light than the dot", () => {
    const capsuleOverDisc = (stretch: number) => (Math.PI + 4 * (stretch - 1)) / Math.PI;
    for (const stretch of [1.5, 2, 5]) expect(streakDimming(stretch)).toBeCloseTo(1 / capsuleOverDisc(stretch));
    expect(streakDimming(3)).toBeLessThan(streakDimming(2));
  });
});

describe("the shader chunks", () => {
  it("declare the functions the swarm shader calls", () => {
    expect(STREAK_VERTEX_GLSL).toContain("vec3 pointStreak(vec2 travelPixels, float diameterPixels)");
    expect(STREAK_VERTEX_GLSL).toContain("float streakDimming(float stretch)");
    expect(STREAK_VERTEX_GLSL).toContain("vec2 travelPixels(vec4 nowClip, vec4 earlierClip, float viewportHeight)");
    expect(STREAK_VERTEX_GLSL).toContain("bool appearedSince(float brightnessNow, float brightnessEarlier)");
    expect(STREAK_FRAGMENT_GLSL).toContain("float streakedDisc(vec2 pointCoordinate, vec3 streak)");
  });
});
