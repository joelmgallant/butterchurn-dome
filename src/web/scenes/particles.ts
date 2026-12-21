import * as THREE from "three";
import { createAnchor } from "./anchor";
import { createParticleLayout } from "./particleLayout";
import { pulseScale, smoothedBass } from "./particlePulse";
import type { SceneFactory } from "./types";

/** How many points the cloud has. The first thing to lower if the headset cannot hold frame rate. */
export const PARTICLE_COUNT = 40_000;
/** Nothing sits nearer the viewer than this when the scene is swapped in. */
const INNER_RADIUS_M = 1.5;
/** Far enough for depth, near enough that the furthest points are still more than a pixel or two. */
const OUTER_RADIUS_M = 6;
/**
 * A point's width at average loudness. Small on purpose: the points blend additively, so every
 * pixel of every point is paid for, and at this size the whole cloud covers about half of the
 * view once over (about one and a half times at the top of a pulse).
 */
const POINT_DIAMETER_M = 0.045;
const LAYOUT_SEED = 40_000;

const VERTEX_SHADER = /* glsl */ `
  uniform sampler2D map;
  uniform float pointDiameter;
  uniform float viewportHeight;
  attribute vec2 frameCoordinate;
  varying vec3 vColour;

  // No point is dimmer than this faint grey. Where the frame is black the cloud would vanish
  // and leave the viewer in an empty void; this keeps it there as dust, still a place with depth.
  const float FAINTEST_POINT = 0.1;
  // Below this a point shimmers as it crosses pixel boundaries.
  const float MIN_POINT_PIXELS = 1.5;
  // A point the viewer leans right up to stays a point instead of filling the view.
  const float MAX_POINT_HEIGHTS = 0.03;

  void main() {
    // The frame has no mipmaps and a vertex shader has no derivatives to choose a level from,
    // so the level is named. The coordinate was mirrored into 0..1 when the layout was made.
    vColour = max(textureLod(map, frameCoordinate, 0.0).rgb, vec3(FAINTEST_POINT));

    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;

    // projectionMatrix[1][1] is the view's height in clip space at one metre, so this is the
    // point's width in pixels of whatever is being drawn into: the page or one eye.
    float distanceAhead = max(-viewPosition.z, 0.001);
    float pixels = pointDiameter * projectionMatrix[1][1] * 0.5 * viewportHeight / distanceAhead;
    gl_PointSize = clamp(pixels, MIN_POINT_PIXELS, MAX_POINT_HEIGHTS * viewportHeight);
  }
`;

// Round with a soft edge. Butterchurn's output is already display-encoded, so the colour goes
// straight out; the alpha only weights how much of it is added.
const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColour;
  void main() {
    float fromCentre = length(gl_PointCoord - 0.5) * 2.0;
    float coverage = 1.0 - smoothstep(0.4, 1.0, fromCentre);
    gl_FragColor = vec4(vColour, coverage);
  }
`;

/** A cloud of points in a shell around the viewer, each coloured from its own spot in the MilkDrop frame. */
export const createParticlesScene: SceneFactory = ({ texture }, { tilesAcross, tilesDown }) => {
  const layout = createParticleLayout({
    count: PARTICLE_COUNT,
    innerRadius: INNER_RADIUS_M,
    outerRadius: OUTER_RADIUS_M,
    tilesAcross,
    tilesDown,
    seed: LAYOUT_SEED,
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(layout.positions, 3));
  geometry.setAttribute("frameCoordinate", new THREE.BufferAttribute(layout.textureCoordinates, 2));

  const uniforms = {
    map: { value: texture },
    pointDiameter: { value: POINT_DIAMETER_M },
    viewportHeight: { value: 1 },
  };
  // Additive, with no depth test or write: points need no sorting, soft edges cost nothing
  // extra, and a dark point adds next to nothing instead of covering a lit one with a black disc.
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  // Point sizes are in pixels of the buffer being drawn into, and an eye buffer in the headset
  // is far taller than the flat page. The height is read here, as each view is about to be
  // drawn, because this is the one place a scene is handed it.
  const viewport = new THREE.Vector4();
  points.onBeforeRender = (renderer) => {
    renderer.getCurrentViewport(viewport);
    if (viewport.w === uniforms.viewportHeight.value) return;
    uniforms.viewportHeight.value = viewport.w;
    material.uniformsNeedUpdate = true;
  };

  const anchor = createAnchor(points);
  let bass = 1;

  return {
    name: "particles",
    object: points,
    /** The cloud stays where it was put, so moving the head moves through it; only the size pulses. */
    update(frame) {
      anchor(frame);
      bass = smoothedBass(bass, frame.levels.bass, frame.delta);
      uniforms.pointDiameter.value = POINT_DIAMETER_M * pulseScale(bass);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
};
