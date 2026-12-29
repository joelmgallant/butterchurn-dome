import { describe, expect, it } from "vitest";
import { FORMATIONS, formationIndex } from "../src/web/scenes/formations/index";
import { SWARM_FRAGMENT_SHADER, swarmVertexShader } from "../src/web/scenes/swarmShader";
import { FORMATION_NAMES } from "../src/web/scenes/types";

describe("swarmVertexShader", () => {
  const shader = swarmVertexShader();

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
    const untilSettledReturn = shader.slice(shader.indexOf("vec4 swarmPoint("), shader.indexOf("if (shiftProgress >= 1.0) return"));
    expect(untilSettledReturn).toContain("formationPoint(toFormation");
    expect(untilSettledReturn).not.toContain("formationPoint(fromFormation");
  });
});

describe("the swarm's own motion in the shader", () => {
  const shader = swarmVertexShader();

  it("adds the drift and the ripple to the point's place in its formation", () => {
    expect(shader).toContain("place + driftOffset(place) + ripplePush(place)");
    expect(shader).toContain("movedPlace(placed.xyz)");
    expect(shader.indexOf("vec3 driftOffset(")).toBeLessThan(shader.indexOf("vec3 movedPlace("));
  });
});

describe("the points' look in the shader", () => {
  const shader = swarmVertexShader();

  it("draws each point at its own size and brightens its colour by its twinkle", () => {
    expect(shader).toContain("pointDiameter * pointScale(lookSeeds.x)");
    expect(shader).toContain(".rgb * twinkle(lookSeeds.y, clock)");
    expect(shader.indexOf("float pointScale(")).toBeLessThan(shader.indexOf("void main()"));
  });
});

describe("SWARM_FRAGMENT_SHADER", () => {
  it("weights the colour by the point's brightness, so a dimmed point adds less light", () => {
    expect(SWARM_FRAGMENT_SHADER).toContain("softDisc(gl_PointCoord) * vBrightness");
  });
});
