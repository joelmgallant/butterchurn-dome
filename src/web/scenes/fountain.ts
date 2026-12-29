import * as THREE from "three";
import { createAnchorAhead } from "./anchor";
import { createFountainLayout } from "./fountainLayout";
import { FADE_SHARE, GRAVITY_M_S2, wrappedSeconds } from "./fountainMotion";
import { pulseScale, smoothedBass } from "./particlePulse";
import { POINT_SIZE_GLSL, SOFT_DISC_GLSL, createAdditivePoints } from "./pointSprite";
import type { SceneFactory } from "./types";

/** A starting number, below what the cloud holds at frame rate. The first thing to change after measuring. */
export const FOUNTAIN_POINT_COUNT = 20_000;
/** The base of the jet: on the floor, far enough ahead that its top is in view without looking up. */
const PLACEMENT = { distance: 2, height: 0 };
const POINT_DIAMETER_M = 0.02;
const LAYOUT_SEED = 20_000;

// fountainMotion.ts is the reference for this: fountainPoint() is the same arc, scale and fade.
// Everything a point needs is in attributes written once; per frame only the clock and the
// bass scale change, so nothing is uploaded and the processor does no per-point work.
const VERTEX_SHADER = /* glsl */ `
  const float GRAVITY_M_S2 = ${GRAVITY_M_S2.toFixed(4)};
  const float FADE_SHARE = ${FADE_SHARE.toFixed(4)};

  uniform sampler2D map;
  uniform float seconds;
  uniform float bassScale;
  uniform float pointDiameter;
  uniform float viewportHeight;
  // x: the loop's length in seconds. y: where in the loop the point starts, 0..1.
  attribute vec2 timing;
  attribute vec2 frameCoordinate;
  varying vec3 vColour;
  varying float vFade;
  ${POINT_SIZE_GLSL}

  void main() {
    // The frame has no mipmaps and a vertex shader has no derivatives to choose a level from,
    // so the level is named.
    vColour = textureLod(map, frameCoordinate, 0.0).rgb;

    // three.js counts the points by the attribute named position; here it holds the launch velocity.
    vec3 launchVelocity = position;
    float loopSeconds = timing.x;
    float age = fract(seconds / loopSeconds + timing.y) * loopSeconds;
    float height = max(0.0, launchVelocity.y * age - 0.5 * GRAVITY_M_S2 * age * age);
    vec3 fromBase = vec3(launchVelocity.x * age, height, launchVelocity.z * age) * bassScale;
    vFade = clamp((loopSeconds - age) / (FADE_SHARE * loopSeconds), 0.0, 1.0);

    vec4 viewPosition = modelViewMatrix * vec4(fromBase, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = pointSizePixels(viewPosition, pointDiameter, viewportHeight);
  }
`;

// As the other particle scenes, with the fade: a point thins to nothing before its loop
// starts again, in its alpha, so over the real room it leaves no dark disc behind.
const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColour;
  varying float vFade;
  ${SOFT_DISC_GLSL}
  void main() {
    gl_FragColor = vec4(vColour, softDisc(gl_PointCoord) * vFade);
  }
`;

/** A jet of points rising from the floor ahead of the viewer and falling back, higher on bass. */
export const createFountainScene: SceneFactory = ({ texture }) => {
  const layout = createFountainLayout({ count: FOUNTAIN_POINT_COUNT, seed: LAYOUT_SEED });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(layout.velocities, 3));
  geometry.setAttribute("timing", new THREE.BufferAttribute(layout.timings, 2));
  geometry.setAttribute("frameCoordinate", new THREE.BufferAttribute(layout.frameCoordinates, 2));

  const uniforms = {
    map: { value: texture },
    seconds: { value: 0 },
    bassScale: { value: 1 },
    pointDiameter: { value: POINT_DIAMETER_M },
    viewportHeight: { value: 1 },
  };
  const { points, material } = createAdditivePoints(geometry, uniforms, {
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
  });

  const anchor = createAnchorAhead(points, PLACEMENT);
  let bass = 1;

  return {
    name: "fountain",
    object: points,
    /** The fountain stays where it was put when it came in; only the clock and the bass move it. */
    update(frame) {
      anchor(frame);
      bass = smoothedBass(bass, frame.levels.bass, frame.delta);
      uniforms.seconds.value = wrappedSeconds(frame.seconds);
      uniforms.bassScale.value = pulseScale(bass);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
};
