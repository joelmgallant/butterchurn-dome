import { describe, expect, it } from "vitest";
import { FORMATIONS, formationIndex } from "../src/web/scenes/formations/index";
import { swarmFragmentShader, swarmVertexShader } from "../src/web/scenes/swarmShader";
import { FORMATION_NAMES } from "../src/web/scenes/types";

describe("swarmVertexShader", () => {
  const shader = swarmVertexShader(false);

  it("holds every formation's chunk, and picks each by its number", () => {
    for (const name of FORMATION_NAMES) {
      expect(shader).toContain(FORMATIONS[name].glsl);
      expect(shader).toContain(`if (formation == ${formationIndex(name)}) return ${name}Formation(seeds, clock);`);
    }
  });

  it("declares what each chunk is written against before the chunk itself", () => {
    const declared = shader.indexOf("struct PointSeeds");
    expect(declared).toBeGreaterThan(-1);
    for (const name of FORMATION_NAMES) expect(shader.indexOf(`vec4 ${name}Formation(`)).toBeGreaterThan(declared);
    expect(shader.indexOf("vec4 formationPoint(")).toBeGreaterThan(shader.indexOf("float pointShiftShare("));
  });

  it("works out the formation being left only during a shift", () => {
    const untilSettledReturn = shader.slice(shader.indexOf("vec4 swarmPoint("), shader.indexOf("if (progress >= 1.0) return"));
    expect(untilSettledReturn).toContain("formationPoint(toFormation");
    expect(untilSettledReturn).not.toContain("formationPoint(fromFormation");
  });
});

describe("the swarm's own motion in the shader", () => {
  const shader = swarmVertexShader(false);

  it("adds the drift and the ripple to the point's place in its formation", () => {
    expect(shader).toContain("place + driftOffset(place) + ripplePush(place)");
    expect(shader).toContain("movedPlace(placed.xyz)");
    expect(shader.indexOf("vec3 driftOffset(")).toBeLessThan(shader.indexOf("vec3 movedPlace("));
  });
});

describe("the points' look in the shader", () => {
  const shader = swarmVertexShader(false);

  it("draws each point at its own size and brightens its colour by its twinkle", () => {
    expect(shader).toContain("pointDiameter * pointScale(lookSeeds.x)");
    expect(shader).toContain(".rgb * twinkle(lookSeeds.y, clock)");
    expect(shader.indexOf("float pointScale(")).toBeLessThan(shader.indexOf("void main()"));
  });
});

describe("swarmFragmentShader", () => {
  it("weights the colour by the point's brightness, so a dimmed point adds less light", () => {
    expect(swarmFragmentShader(false)).toContain("softDisc(gl_PointCoord) * vBrightness");
    expect(swarmFragmentShader(true)).toContain("streakedDisc(gl_PointCoord, vStreak) * vBrightness");
  });
});

describe("streaks in the shader", () => {
  const withStreaks = swarmVertexShader(true);
  const without = swarmVertexShader(false);

  it("works the point's place out a second time, a moment earlier, only when streaks are on", () => {
    expect(withStreaks).toContain("swarmPoint(seeds, clock - STREAK_SECONDS, earlierShiftProgress)");
    expect(withStreaks.match(/swarmPoint\(seeds, /g)).toHaveLength(2);
    expect(without.match(/swarmPoint\(seeds, /g)).toHaveLength(1);
  });

  it("leaves no trace of streaks in the shader without them", () => {
    for (const shader of [without, swarmFragmentShader(false)]) {
      expect(shader).not.toMatch(/streak/i);
      expect(shader).not.toContain("earlierShiftProgress");
    }
  });

  it("stretches the point's square, dims it by its stretch, and hands the streak to the fragment shader", () => {
    expect(withStreaks).toContain("gl_PointSize = diameterPixels * vStreak.z;");
    expect(withStreaks).toContain("vBrightness *= streakDimming(vStreak.z);");
    expect(swarmFragmentShader(true)).toContain("flat varying vec3 vStreak;");
    expect(withStreaks).toContain("flat varying vec3 vStreak;");
  });

  it("works the earlier place out with the hold the rain had then, and the place now with the hold it has now", () => {
    const now = withStreaks.indexOf("heldSeconds = rainHeld;");
    const earlier = withStreaks.indexOf("heldSeconds = earlierRainHeld;");
    expect(now).toBeGreaterThan(-1);
    expect(now).toBeLessThan(withStreaks.indexOf("swarmPoint(seeds, clock, shiftProgress)"));
    expect(earlier).toBeGreaterThan(withStreaks.indexOf("swarmPoint(seeds, clock, shiftProgress)"));
    expect(earlier).toBeLessThan(withStreaks.indexOf("swarmPoint(seeds, clock - STREAK_SECONDS"));
    expect(without).toContain("heldSeconds = rainHeld;");
    expect(without).not.toContain("earlierRainHeld");
  });

  it("draws a point that has only just appeared as a dot", () => {
    expect(withStreaks).toContain("appearedSince(placed.w, earlier.w) ? vec2(0.0) : travelPixels(");
  });

  it("is otherwise the same shader", () => {
    expect(withStreaks).toContain("place + driftOffset(place) + ripplePush(place)");
    expect(withStreaks).toContain("pointDiameter * pointScale(lookSeeds.x)");
  });
});
