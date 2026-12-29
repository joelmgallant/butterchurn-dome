import * as THREE from "three";
import { createAnchorAhead } from "./anchor";
import { createOrbLayout } from "./orbLayout";
import { ORB_RADIUS_M, WAVE_REACH } from "./orbMotion";
import { pulseScale, smoothedBass } from "./particlePulse";
import { COLOURED_POINT_FRAGMENT_SHADER, POINT_SIZE_GLSL, createAdditivePoints } from "./pointSprite";
import type { SceneFactory } from "./types";

/** A starting number, below what the cloud holds at frame rate. The first thing to change after measuring. */
export const ORB_POINT_COUNT = 15_000;
/** The orb's centre: within reach but not in the viewer's face, at chest height. */
const PLACEMENT = { distance: 1.5, height: 1.2 };
/** About the gap between neighbouring points at rest, so the shell reads as a surface of light. */
const POINT_DIAMETER_M = 0.012;
const LAYOUT_SEED = 15_000;

// orbMotion.ts is the reference for the radius and the waveform lookup: change them together.
// Nothing is uploaded per frame but the uniforms. A custom shader does not get the waveform
// texture's offset applied for it (see waveform.ts), hence `newestRow`.
const VERTEX_SHADER = /* glsl */ `
  const float ORB_RADIUS_M = ${ORB_RADIUS_M.toFixed(4)};
  const float WAVE_REACH = ${WAVE_REACH.toFixed(4)};
  const float HALF_TURN = 3.14159265;

  uniform sampler2D map;
  uniform sampler2D waveform;
  uniform float newestRow;
  uniform float swell;
  uniform float pointDiameter;
  uniform float viewportHeight;
  attribute vec2 frameCoordinate;
  varying vec3 vColour;
  ${POINT_SIZE_GLSL}

  void main() {
    // Neither texture has mipmaps and a vertex shader has no derivatives to choose a level
    // from, so the level is named.
    vColour = textureLod(map, frameCoordinate, 0.0).rgb;
    float alongWaveform = acos(clamp(position.y, -1.0, 1.0)) / HALF_TURN;
    float wave = (textureLod(waveform, vec2(alongWaveform, newestRow), 0.0).r * 255.0 - 128.0) / 127.0;
    float radius = ORB_RADIUS_M * swell * (1.0 + WAVE_REACH * wave);

    vec4 viewPosition = modelViewMatrix * vec4(position * radius, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = pointSizePixels(viewPosition, pointDiameter, viewportHeight);
  }
`;

/** A ball of points ahead of the viewer: the waveform ripples round it and bass swells it. */
export const createOrbScene: SceneFactory = ({ texture, waveform }, { tilesAcross, tilesDown }) => {
  const layout = createOrbLayout({ count: ORB_POINT_COUNT, tilesAcross, tilesDown, seed: LAYOUT_SEED });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(layout.directions, 3));
  geometry.setAttribute("frameCoordinate", new THREE.BufferAttribute(layout.frameCoordinates, 2));

  const uniforms = {
    map: { value: texture },
    waveform: { value: waveform },
    newestRow: { value: waveform.offset.y },
    swell: { value: 1 },
    pointDiameter: { value: POINT_DIAMETER_M },
    viewportHeight: { value: 1 },
  };
  const { points, material } = createAdditivePoints(geometry, uniforms, {
    vertexShader: VERTEX_SHADER,
    fragmentShader: COLOURED_POINT_FRAGMENT_SHADER,
  });

  const anchor = createAnchorAhead(points, PLACEMENT);
  let bass = 1;

  return {
    name: "orb",
    object: points,
    /** The orb stays where it was put when it came in, so the viewer can walk round it. */
    update(frame) {
      anchor(frame);
      bass = smoothedBass(bass, frame.levels.bass, frame.delta);
      uniforms.swell.value = pulseScale(bass);
      uniforms.newestRow.value = waveform.offset.y;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
};
