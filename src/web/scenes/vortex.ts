import * as THREE from "three";
import { createAnchor } from "./anchor";
import { smoothedBass } from "./particlePulse";
import { COLOURED_POINT_FRAGMENT_SHADER, POINT_SIZE_GLSL, createAdditivePoints } from "./pointSprite";
import type { SceneFactory } from "./types";
import { createVortexLayout } from "./vortexLayout";
import { BOB_CYCLES_PER_WRAP, BOB_REACH_M, vortexWiden, wrapShare } from "./vortexMotion";

/** A starting number, below what the cloud holds at frame rate. The first thing to change after measuring. */
export const VORTEX_POINT_COUNT = 30_000;
const POINT_DIAMETER_M = 0.03;
const LAYOUT_SEED = 30_000;

// vortexMotion.ts is the reference for this: vortexPoint() is the same orbit, bob and widening.
// Everything a point needs is in attributes written once; per frame only the clock and the
// widening change, so nothing is uploaded and the processor does no per-point work.
const VERTEX_SHADER = /* glsl */ `
  const float BOB_CYCLES_PER_WRAP = ${BOB_CYCLES_PER_WRAP.toFixed(1)};
  const float BOB_REACH_M = ${BOB_REACH_M.toFixed(4)};
  const float FULL_TURN = 6.28318531;

  uniform sampler2D map;
  // How far through its wrap the clock is, 0..1: see TIME_WRAP_SECONDS.
  uniform float wrapShare;
  uniform float widen;
  uniform float pointDiameter;
  uniform float viewportHeight;
  // x: whole turns per wrap of the clock. y: where in its bob the point starts, 0..1.
  attribute vec2 orbit;
  attribute vec2 frameCoordinate;
  varying vec3 vColour;
  ${POINT_SIZE_GLSL}

  void main() {
    // The frame has no mipmaps and a vertex shader has no derivatives to choose a level from,
    // so the level is named.
    vColour = textureLod(map, frameCoordinate, 0.0).rgb;

    // three.js counts the points by the attribute named position; here it holds the point's
    // place in the disc: radius, resting height, and starting share of a turn.
    float radius = position.x * widen;
    // Only the fraction of a turn matters, and taking it first keeps the angle small and exact.
    float angle = FULL_TURN * fract(orbit.x * wrapShare + position.z);
    float bob = BOB_REACH_M * sin(FULL_TURN * fract(BOB_CYCLES_PER_WRAP * wrapShare + orbit.y));
    vec3 fromCentre = vec3(radius * cos(angle), position.y + bob, radius * sin(angle));

    vec4 viewPosition = modelViewMatrix * vec4(fromCentre, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = pointSizePixels(viewPosition, pointDiameter, viewportHeight);
  }
`;

/** A slow disc of points turning round the viewer at head height, the inner ones pulling ahead. */
export const createVortexScene: SceneFactory = ({ texture }) => {
  const layout = createVortexLayout({ count: VORTEX_POINT_COUNT, seed: LAYOUT_SEED });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(layout.places, 3));
  geometry.setAttribute("orbit", new THREE.BufferAttribute(layout.orbits, 2));
  geometry.setAttribute("frameCoordinate", new THREE.BufferAttribute(layout.frameCoordinates, 2));

  const uniforms = {
    map: { value: texture },
    wrapShare: { value: 0 },
    widen: { value: 1 },
    pointDiameter: { value: POINT_DIAMETER_M },
    viewportHeight: { value: 1 },
  };
  const { points, material } = createAdditivePoints(geometry, uniforms, {
    vertexShader: VERTEX_SHADER,
    fragmentShader: COLOURED_POINT_FRAGMENT_SHADER,
  });

  // Centred on the head once, when the scene comes in: the disc then stays in the room, so
  // the viewer can lean and walk about inside it.
  const anchor = createAnchor(points);
  let bass = 1;

  return {
    name: "vortex",
    object: points,
    update(frame) {
      anchor(frame);
      bass = smoothedBass(bass, frame.levels.bass, frame.delta);
      uniforms.wrapShare.value = wrapShare(frame.seconds);
      uniforms.widen.value = vortexWiden(bass);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
};
