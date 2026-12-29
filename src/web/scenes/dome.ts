import * as THREE from "three";
import { ROOM_ALPHA_GLSL, showRoomThrough } from "./roomAlpha";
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
  uniform float brightness;
  uniform float room;
  varying vec2 vUv;
  ${ROOM_ALPHA_GLSL}
  void main() {
    vec2 mirrored = 1.0 - abs(1.0 - mod(vUv * tiles, 2.0));
    vec3 colour = texture2D(map, mirrored).rgb * brightness;
    gl_FragColor = vec4(colour, roomAlpha(colour, room));
  }
`;

/**
 * The dome itself: a sphere seen from inside, textured with the MilkDrop frame and drawn
 * behind everything else. The terrain uses it too, dimmed, as its sky. A brightness of 1
 * shows the frame exactly as it is. It starts solid; `setRoom` lets the real room through.
 */
export function createDomeMesh(texture: THREE.Texture, tiles: THREE.Vector2, brightness: number) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: texture },
      tiles: { value: tiles },
      brightness: { value: brightness },
      room: { value: 0 },
    },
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
    mesh,
    /** How much of the real room shows through the dark parts of the frame, 0 to 1. */
    setRoom(room: number) {
      showRoomThrough(material, room);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** A sphere seen from inside, textured with the MilkDrop frame. */
export const createDomeScene: SceneFactory = ({ texture }, { tilesAcross, tilesDown }) => {
  const dome = createDomeMesh(texture, new THREE.Vector2(tilesAcross, tilesDown), 1);

  return {
    name: "dome",
    object: dome.mesh,
    /** Keep the dome centred on the viewer so it reads as infinitely far away. */
    update({ head, room }) {
      dome.mesh.position.copy(head);
      dome.setRoom(room);
    },
    dispose: dome.dispose,
  };
};
