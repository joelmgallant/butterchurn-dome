import * as THREE from "three";
import { ROOM_ALPHA_GLSL, showRoomThrough } from "./roomAlpha";
import { smoothLevel } from "./smoothing";
import { BASS_SMOOTHING_SECONDS, advanceScroll, tunnelSpeed } from "./tunnelMotion";
import type { SceneFactory } from "./types";

/** Walls well outside arm's reach, and close enough that their motion is felt. */
const RADIUS = 3;
/** The tube runs this far both ahead of and behind the viewer. */
const HALF_LENGTH = 40;
/** The walls are at full brightness up to here, then fade, and are black well before the tube ends. */
const FADE_START = 2;
const FADE_END = 32;

/** Copies of the frame around the wall. Even, so the mirrored tiling meets itself with no seam. */
const TILES_AROUND = 6;
/** Each copy is as long as it is wide on the wall, so the frame is not stretched into streaks. */
const TILE_LENGTH = (2 * Math.PI * RADIUS) / TILES_AROUND;
/** A copy and its mirror image: the pattern along the tube repeats exactly this often. */
const SCROLL_PERIOD = 2 * TILE_LENGTH;

const VERTEX_SHADER = /* glsl */ `
  varying float vAround;
  varying float vAlong;
  void main() {
    vAround = uv.x;
    vAlong = position.z;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// The frame is mirror-tiled both ways (a triangle wave), so tiles always meet on matching edges
// and the lookup never leaves 0..1. Butterchurn's output is already display-encoded, so it
// passes through as is. The tube is centred on the viewer, so the distance along it is the
// distance from the viewer, and the walls dim to black long before the open ends. With the
// room showing, that black is where the room comes through.
const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D map;
  uniform float tilesAround;
  uniform float tileLength;
  uniform float scroll;
  uniform vec2 fadeRange;
  uniform float room;
  varying float vAround;
  varying float vAlong;
  ${ROOM_ALPHA_GLSL}
  void main() {
    vec2 tiled = vec2(vAround * tilesAround, (vAlong - scroll) / tileLength);
    vec2 mirrored = 1.0 - abs(1.0 - mod(tiled, 2.0));
    float nearness = 1.0 - smoothstep(fadeRange.x, fadeRange.y, abs(vAlong));
    vec3 colour = texture2D(map, mirrored).rgb * nearness * nearness;
    gl_FragColor = vec4(colour, roomAlpha(colour, room));
  }
`;

/**
 * A long tube around the viewer with the MilkDrop frame on its walls. The walls slide towards
 * the viewer from the front, which reads as travelling forwards, faster on bass.
 */
export const createTunnelScene: SceneFactory = ({ texture }, { tunnelSpeed: speedSetting }) => {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: texture },
      tilesAround: { value: TILES_AROUND },
      tileLength: { value: TILE_LENGTH },
      scroll: { value: 0 },
      fadeRange: { value: new THREE.Vector2(FADE_START, FADE_END) },
      room: { value: 0 },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
  });
  // A cylinder is built along Y; the viewer looks down -Z, so lay it along Z.
  const geometry = new THREE.CylinderGeometry(RADIUS, RADIUS, 2 * HALF_LENGTH, 64, 1, true).rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;

  let smoothedBass = 1;
  let scroll = 0;

  return {
    name: "tunnel",
    object: mesh,
    /**
     * Keeps the viewer on the axis, so no wall or end can ever be reached, and moves the walls.
     * The offset is accumulated, so a change in bass changes the speed and never the position.
     */
    update({ head, delta, levels, room }) {
      mesh.position.copy(head);
      showRoomThrough(material, room);
      smoothedBass = smoothLevel(smoothedBass, levels.bass, delta, BASS_SMOOTHING_SECONDS);
      scroll = advanceScroll(scroll, tunnelSpeed(speedSetting, smoothedBass), delta, SCROLL_PERIOD);
      material.uniforms.scroll.value = scroll;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
};
