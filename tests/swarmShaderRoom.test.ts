import { describe, expect, it } from "vitest";
import { HIDING_GLSL } from "../src/web/scenes/swarmHiding";
import { LANDING_GLSL } from "../src/web/scenes/swarmLanding";
import { swarmFragmentShader, swarmVertexShader } from "../src/web/scenes/swarmShader";

describe("landing in the swarm's shader", () => {
  const landing = swarmVertexShader(false, { land: true });
  const landingStreaked = swarmVertexShader(true, { land: true });

  it("leaves no trace of landing in the shader without it: phase 4's shader, to the letter", () => {
    for (const streaks of [false, true]) {
      const without = swarmVertexShader(streaks, { land: false });
      expect(without).toBe(swarmVertexShader(streaks));
      expect(without).not.toMatch(/land|surface|splash/i);
      expect(without).toContain("vec4 viewPosition = modelViewMatrix * vec4(place, 1.0);");
    }
  });

  it("holds the landing chunk, after the shared chunk it is written against", () => {
    expect(landing).toContain(LANDING_GLSL);
    expect(landing.indexOf("const float FULL_TURN")).toBeGreaterThan(-1);
    expect(landing.indexOf("const float FULL_TURN")).toBeLessThan(landing.indexOf("Landing landPoint("));
  });

  it("lands the point after its drift and ripple, in world space, spread by the point's own seed", () => {
    expect(landing).toContain("vec3 place = movedPlace(placed.xyz);");
    expect(landing).toContain("Landing landing = landPoint((modelMatrix * vec4(place, 1.0)).xyz, lookSeeds.y);");
    expect(landing).toContain("vec4 viewPosition = viewMatrix * vec4(landing.place, 1.0);");
    expect(landing).not.toContain("modelViewMatrix * vec4(place, 1.0)");
  });

  it("dims a point by how much of it shows, and makes a splash brighter and larger", () => {
    expect(landing).toContain("vBrightness *= landing.shown;");
    expect(landing).toContain("vColour *= splashGain(landing.flash);");
    expect(landing).toContain("pointDiameter * pointScale(lookSeeds.x) * splashGrowth(landing.flash)");
  });

  it("does not draw a point the room has touched as a streak", () => {
    expect(landingStreaked).toContain("if (landingTouched(landing)) travel = vec2(0.0);");
    expect(landingStreaked.indexOf("if (landingTouched(landing))")).toBeLessThan(landingStreaked.indexOf("vStreak = pointStreak("));
    expect(landing).not.toContain("if (landingTouched(landing))");
  });

  it("works the earlier place out without landing: only the place now is tested", () => {
    expect(landingStreaked.match(/landPoint\(\(/g)).toHaveLength(1);
  });

  it("changes nothing in the fragment shader", () => {
    expect(swarmFragmentShader(false)).not.toMatch(/land/i);
    expect(swarmFragmentShader(true)).not.toMatch(/land/i);
  });
});

describe("hiding in the swarm's shader", () => {
  it("leaves no trace of hiding in either shader without it: phase 4's shaders, to the letter", () => {
    for (const streaks of [false, true]) {
      expect(swarmVertexShader(streaks, { land: false, hide: false })).toBe(swarmVertexShader(streaks));
      expect(swarmFragmentShader(streaks, { hide: false })).toBe(swarmFragmentShader(streaks));
      for (const shader of [swarmVertexShader(streaks), swarmFragmentShader(streaks)]) {
        expect(shader).not.toMatch(/hideAmount|roomDepth|vMetresAhead|shownInRoom/);
      }
    }
  });

  it("hands each point's distance ahead of the eye from the vertex shader to the fragment shader", () => {
    for (const streaks of [false, true]) {
      const vertex = swarmVertexShader(streaks, { hide: true });
      expect(vertex).toContain("varying float vMetresAhead;");
      expect(vertex).toContain("vMetresAhead = -viewPosition.z;");
      expect(vertex.indexOf("vMetresAhead = -viewPosition.z;")).toBeGreaterThan(vertex.indexOf("vec4 viewPosition ="));
    }
  });

  it("measures the distance to where a landed point is drawn, less the slack a splash is given against its own surface", () => {
    const vertex = swarmVertexShader(false, { land: true, hide: true });
    expect(vertex).toContain("vMetresAhead = -viewPosition.z - hidingSlack(landing);");
    expect(vertex.indexOf("vMetresAhead = ")).toBeGreaterThan(vertex.indexOf("viewMatrix * vec4(landing.place, 1.0)"));
  });

  it("holds the hiding chunk in the fragment shader and weights each pixel by how much of the point shows", () => {
    expect(swarmFragmentShader(false, { hide: true })).toContain(HIDING_GLSL);
    expect(swarmFragmentShader(false, { hide: true })).toContain("softDisc(gl_PointCoord) * vBrightness * shownInRoom()");
    expect(swarmFragmentShader(true, { hide: true })).toContain("streakedDisc(gl_PointCoord, vStreak) * vBrightness * shownInRoom()");
  });

  it("is independent of landing: either can be in the shader without the other", () => {
    expect(swarmVertexShader(true, { land: true })).not.toMatch(/vMetresAhead/);
    expect(swarmVertexShader(true, { hide: true })).not.toMatch(/landPoint|surface|hidingSlack/);
  });
});
