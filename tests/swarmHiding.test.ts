import { describe, expect, it } from "vitest";
import {
  HIDE_SOFT_EDGE_M,
  HIDING_GLSL,
  HIDING_VERTEX_GLSL,
  hideAmount,
  metresFromDepth,
  shownBehind,
} from "../src/web/scenes/swarmHiding";

/** The depth-buffer value a perspective projection gives a distance: what metresFromDepth() undoes. */
function depthOf(metres: number, near: number, far: number): number {
  return ((far === Infinity ? 1 : far / (far - near)) * (metres - near)) / metres;
}

describe("metresFromDepth", () => {
  it("is the near distance at depth 0 and the far distance at depth 1", () => {
    expect(metresFromDepth(0, 0.1, 100)).toBeCloseTo(0.1);
    expect(metresFromDepth(1, 0.1, 100)).toBeCloseTo(100);
  });

  it("undoes the projection in between, where depth is far from even over distance", () => {
    for (const metres of [0.25, 1, 1.5, 4, 30]) {
      expect(metresFromDepth(depthOf(metres, 0.1, 100), 0.1, 100)).toBeCloseTo(metres, 5);
    }
    // Half the depth range is used up within a fifth of a metre.
    expect(metresFromDepth(0.5, 0.1, 100)).toBeLessThan(0.2);
  });

  it("works with a far distance of infinity, as the headset reports", () => {
    expect(metresFromDepth(0, 0.1, Infinity)).toBeCloseTo(0.1);
    for (const metres of [0.25, 1.5, 4, 30]) {
      expect(metresFromDepth(depthOf(metres, 0.1, Infinity), 0.1, Infinity)).toBeCloseTo(metres, 5);
    }
  });

  it("reads the far end of an infinite range as very far away, not as an error", () => {
    const farthest = metresFromDepth(1, 0.1, Infinity);
    expect(Number.isFinite(farthest)).toBe(true);
    expect(farthest).toBeGreaterThan(10_000);
  });
});

describe("shownBehind", () => {
  it("shows all of a point in front of the real surface, or level with it", () => {
    expect(shownBehind(1, 2, 1)).toBe(1);
    expect(shownBehind(2, 2, 1)).toBe(1);
  });

  it("fades the point across the soft edge behind the surface", () => {
    expect(shownBehind(2 + HIDE_SOFT_EDGE_M / 2, 2, 1)).toBeCloseTo(0.5);
    expect(shownBehind(2 + HIDE_SOFT_EDGE_M / 4, 2, 1)).toBeCloseTo(0.75);
  });

  it("shows none of a point further behind than the soft edge", () => {
    expect(shownBehind(2 + HIDE_SOFT_EDGE_M, 2, 1)).toBeCloseTo(0);
    expect(shownBehind(5, 2, 1)).toBe(0);
  });

  it("always shows all of the point when the hiding amount is 0", () => {
    expect(shownBehind(1, 2, 0)).toBe(1);
    expect(shownBehind(5, 2, 0)).toBe(1);
  });

  it("dims a hidden point by the hiding amount in between", () => {
    expect(shownBehind(5, 2, 0.25)).toBe(0.75);
  });
});

describe("hideAmount", () => {
  it("is the room amount when hiding is on and there is a depth picture", () => {
    expect(hideAmount(1, true, true)).toBe(1);
    expect(hideAmount(0.4, true, true)).toBe(0.4);
    expect(hideAmount(0, true, true)).toBe(0);
  });

  it("is 0 with hiding off or with no depth picture, however much of the room shows", () => {
    expect(hideAmount(1, false, true)).toBe(0);
    expect(hideAmount(1, true, false)).toBe(0);
  });
});

describe("HIDING_GLSL", () => {
  it("is written with the twin's soft edge", () => {
    expect(HIDING_GLSL).toContain(`/ ${HIDE_SOFT_EDGE_M}, 0.0, 1.0)`);
  });

  it("looks the depth up as three.js's own depth mesh does: a layer per eye, by which part of the frame the pixel is in", () => {
    expect(HIDING_GLSL).toContain("uniform sampler2DArray roomDepth;");
    expect(HIDING_GLSL).toContain("vec2 coord = gl_FragCoord.xy / roomDepthEyeSize;");
    expect(HIDING_GLSL).toContain("float eye = coord.x >= 1.0 ? 1.0 : 0.0;");
    expect(HIDING_GLSL).toContain("texture(roomDepth, vec3(coord.x - eye, coord.y, eye)).r");
  });

  it("does no lookup at all while the hiding amount is 0", () => {
    const body = HIDING_GLSL.slice(HIDING_GLSL.indexOf("float shownInRoom()"));
    expect(body.indexOf("if (hideAmount <= 0.0) return 1.0;")).toBeGreaterThan(-1);
    expect(body.indexOf("if (hideAmount <= 0.0) return 1.0;")).toBeLessThan(body.indexOf("texture("));
  });

  it("is handed the point's distance by the vertex shader", () => {
    expect(HIDING_VERTEX_GLSL).toContain("varying float vMetresAhead;");
    expect(HIDING_GLSL).toContain("varying float vMetresAhead;");
  });
});
