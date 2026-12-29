import * as THREE from "three";

/**
 * What every particle scene shares: how wide a point is drawn, its round soft edge, and the
 * additive material. Kept in one place so the four scenes cannot drift apart.
 */

// projectionMatrix[1][1] is the view's height in clip space at one metre, so the result is the
// point's width in pixels of whatever is being drawn into: the page or one eye.
export const POINT_SIZE_GLSL = /* glsl */ `
  // Below this a point shimmers as it crosses pixel boundaries.
  const float MIN_POINT_PIXELS = 1.5;
  // A point the viewer leans right up to stays a point instead of filling the view.
  const float MAX_POINT_HEIGHTS = 0.03;

  float pointSizePixels(vec4 viewPosition, float diameterMetres, float viewportHeight) {
    float distanceAhead = max(-viewPosition.z, 0.001);
    float pixels = diameterMetres * projectionMatrix[1][1] * 0.5 * viewportHeight / distanceAhead;
    return clamp(pixels, MIN_POINT_PIXELS, MAX_POINT_HEIGHTS * viewportHeight);
  }
`;

// Round with a soft edge: how much of the point's colour is added at this spot of its square.
export const SOFT_DISC_GLSL = /* glsl */ `
  float softDisc(vec2 pointCoordinate) {
    float fromCentre = length(pointCoordinate - 0.5) * 2.0;
    return 1.0 - smoothstep(0.4, 1.0, fromCentre);
  }
`;

/**
 * Point sizes are in pixels of the buffer being drawn into, and an eye buffer in the headset
 * is far taller than the flat page. The height is read as each view is about to be drawn,
 * because that is the one place a scene is handed it, and written to the given uniform.
 */
export function trackViewportHeight(
  points: THREE.Points,
  uniform: { value: number },
  material: THREE.ShaderMaterial,
): void {
  const viewport = new THREE.Vector4();
  points.onBeforeRender = (renderer) => {
    renderer.getCurrentViewport(viewport);
    if (viewport.w === uniform.value) return;
    uniform.value = viewport.w;
    material.uniformsNeedUpdate = true;
  };
}

export interface PointShaders {
  vertexShader: string;
  fragmentShader: string;
}

/**
 * The points of a particle scene. Additive, with no depth test or write: points need no
 * sorting, soft edges cost nothing extra, and a dark point adds next to nothing instead of
 * covering a lit one with a black disc. The shaders move the points, so three.js's culling
 * would be wrong.
 *
 * The colour is added exactly as three.js's AdditiveBlending adds it, but the picture's alpha
 * is left as it was found. In a mixed-reality session alpha is what hides the real room, and
 * AdditiveBlending adds each point's coverage to it whatever the point's colour: a dark point
 * would then show as a dark disc over the room. Left alone, the alpha is the backdrop's, so
 * points are light added to the room or to the black, and nothing else.
 */
export function createAdditivePoints<Uniforms extends { viewportHeight: { value: number } }>(
  geometry: THREE.BufferGeometry,
  uniforms: Uniforms,
  shaders: PointShaders,
): { points: THREE.Points; material: THREE.ShaderMaterial } {
  const material = new THREE.ShaderMaterial({
    uniforms,
    ...shaders,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  trackViewportHeight(points, uniforms.viewportHeight, material);
  return { points, material };
}

/**
 * The fragment shader of a point that is all one colour: the colour its vertex shader took
 * from the MilkDrop frame. Butterchurn's output is already display-encoded, so it goes
 * straight out; the alpha only weights how much of it is added.
 */
export const COLOURED_POINT_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColour;
  ${SOFT_DISC_GLSL}
  void main() {
    gl_FragColor = vec4(vColour, softDisc(gl_PointCoord));
  }
`;
