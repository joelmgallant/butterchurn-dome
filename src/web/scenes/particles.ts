import * as THREE from "three";
import { createAnchor } from "./anchor";
import { createParticleLayout } from "./particleLayout";
import { pulseScale, smoothedBass } from "./particlePulse";
import { COLOURED_POINT_FRAGMENT_SHADER, POINT_SIZE_GLSL, createAdditivePoints } from "./pointSprite";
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
 * view once over (about as much again at the top of a pulse).
 */
const POINT_DIAMETER_M = 0.045;
const LAYOUT_SEED = 40_000;

const VERTEX_SHADER = /* glsl */ `
  uniform sampler2D map;
  uniform float pointDiameter;
  uniform float viewportHeight;
  attribute vec2 frameCoordinate;
  varying vec3 vColour;
  ${POINT_SIZE_GLSL}

  void main() {
    // The frame has no mipmaps and a vertex shader has no derivatives to choose a level from,
    // so the level is named. The coordinate was mirrored into 0..1 when the layout was made.
    vColour = textureLod(map, frameCoordinate, 0.0).rgb;

    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = pointSizePixels(viewPosition, pointDiameter, viewportHeight);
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
  const { points, material } = createAdditivePoints(geometry, uniforms, {
    vertexShader: VERTEX_SHADER,
    fragmentShader: COLOURED_POINT_FRAGMENT_SHADER,
  });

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
