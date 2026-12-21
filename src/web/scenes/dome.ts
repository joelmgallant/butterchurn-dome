import * as THREE from "three";
import type { SceneFactory } from "./types";

const RADIUS = 10;

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Mirror-tiles the frame (a triangle wave over the UVs) so neighbouring tiles always meet on
// matching edges. Butterchurn's output is already display-encoded, so it passes through as is.
const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 tiles;
  varying vec2 vUv;
  void main() {
    vec2 mirrored = 1.0 - abs(1.0 - mod(vUv * tiles, 2.0));
    gl_FragColor = vec4(texture2D(map, mirrored).rgb, 1.0);
  }
`;

/** A sphere seen from inside, textured with the MilkDrop frame. */
export const createDomeScene: SceneFactory = ({ texture }, { tilesAcross, tilesDown }) => {
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: texture }, tiles: { value: new THREE.Vector2(tilesAcross, tilesDown) } },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
  });
  const geometry = new THREE.SphereGeometry(RADIUS, 64, 48);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;

  return {
    name: "dome",
    object: mesh,
    /** Keep the dome centred on the viewer so it reads as infinitely far away. */
    update({ head }) {
      mesh.position.copy(head);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
};
