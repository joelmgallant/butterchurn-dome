import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { POINT_SIZE_GLSL, SOFT_DISC_GLSL, createAdditivePoints } from "../src/web/scenes/pointSprite";

function makePoints() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
  const uniforms = { viewportHeight: { value: 1 } };
  return createAdditivePoints(geometry, uniforms, { vertexShader: "", fragmentShader: "" });
}

describe("createAdditivePoints", () => {
  it("adds each point's colour, weighted by its alpha, to what is already drawn", () => {
    const { material } = makePoints();
    expect(material.blending).toBe(THREE.CustomBlending);
    expect(material.blendEquation).toBe(THREE.AddEquation);
    expect(material.blendSrc).toBe(THREE.SrcAlphaFactor);
    expect(material.blendDst).toBe(THREE.OneFactor);
  });

  it("leaves the picture's alpha as it found it, so a point never hides the real room behind it", () => {
    const { material } = makePoints();
    expect(material.blendSrcAlpha).toBe(THREE.ZeroFactor);
    expect(material.blendDstAlpha).toBe(THREE.OneFactor);
  });

  it("neither tests nor writes depth, and is drawn with the blended objects", () => {
    const { material } = makePoints();
    expect(material.transparent).toBe(true);
    expect(material.depthTest).toBe(false);
    expect(material.depthWrite).toBe(false);
  });

  it("is never culled: the shaders move the points", () => {
    expect(makePoints().points.frustumCulled).toBe(false);
  });
});

describe("the shared shader chunks", () => {
  it("declare the functions the particle scenes call", () => {
    expect(POINT_SIZE_GLSL).toContain("float pointSizePixels(vec4 viewPosition, float diameterMetres, float viewportHeight)");
    expect(SOFT_DISC_GLSL).toContain("float softDisc(vec2 pointCoordinate)");
  });
});
