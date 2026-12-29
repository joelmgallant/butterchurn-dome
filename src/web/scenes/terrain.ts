import * as THREE from "three";
import { OLDEST_ROW_V } from "../waveformRing";
import { createAnchor } from "./anchor";
import { createDomeMesh } from "./dome";
import { ROOM_ALPHA_GLSL } from "./roomAlpha";
import { GROUND_DROP_M, TERRAIN_RINGS, TERRAIN_SPOKES, buildTerrainDisc } from "./terrainLayout";
import type { SceneFactory } from "./types";

/** The sky is the dome, dimmed so the ground stands out against it. */
const SKY_BRIGHTNESS = 0.35;

// The ground is displaced here, not on the CPU: the only thing uploaded per frame is the one
// new waveform row. Each vertex reads its own height and the height one step further out; the
// difference is the slope towards the viewer, which with the height itself gives the shading
// that makes the relief readable (lit evenly, a displaced surface looks flat from above).
const VERTEX_SHADER = /* glsl */ `
  // Ridge height at full deflection, in row spacings: the ground steepens the same way near
  // and far, low at the viewer's feet (well under eye level) and tall towards the horizon.
  const float RIDGE_STEEPNESS = 1.3;
  // Held flat at the centre, where every spoke meets and would pile into a spike.
  const float FLAT_RADIUS_M = 0.5;
  // One frame of MilkDrop covers this much ground under the viewer's feet.
  const float TILE_M = 3.0;
  // Tiles widen with distance by this scale, about as fast as perspective shrinks them, so the
  // frame stays recognisable out to the rim instead of shimmering (it has no mipmaps).
  const float TILE_SPREAD_M = 6.0;
  // Where, from the centre (0) to the rim (1), the ground starts to dissolve into the sky.
  const float FADE_START = 0.72;
  const float OLDEST_ROW = ${OLDEST_ROW_V.toFixed(8)};
  const float ROW_STEP = 1.0 / 64.0;
  const float SHADE_BASE = 0.8;
  const float SHADE_PER_HEIGHT = 0.55;
  const float SHADE_PER_SLOPE = 1.6;

  attribute vec2 history;
  attribute float rowSpacing;
  uniform sampler2D waveform;
  uniform float newestRow;
  varying vec2 vSkin;
  varying float vShade;
  varying float vFade;

  // -1.0 to 1.0, with 0.0 at rest. Kept inside the ring: past the oldest row, filtering
  // would blend it with the newest.
  float waveAt(vec2 coordinate) {
    float age = clamp(coordinate.y, 0.0, OLDEST_ROW);
    return (texture2D(waveform, vec2(coordinate.x, age + newestRow)).r * 255.0 - 128.0) / 127.0;
  }

  void main() {
    float distanceOut = length(position.xz);
    float relief = smoothstep(0.0, FLAT_RADIUS_M, distanceOut);
    float wave = waveAt(history) * relief;
    float waveFurtherOut = waveAt(history + vec2(0.0, ROW_STEP)) * relief;
    float height = wave * RIDGE_STEEPNESS * rowSpacing;

    vSkin = position.xz / (TILE_M * (1.0 + distanceOut / TILE_SPREAD_M)) + 0.5;
    vShade = clamp(SHADE_BASE + SHADE_PER_HEIGHT * wave + SHADE_PER_SLOPE * (wave - waveFurtherOut), 0.2, 1.8);
    vFade = 1.0 - smoothstep(FADE_START, 1.0, history.y / OLDEST_ROW);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, height, position.z, 1.0);
  }
`;

// The frame is mirror-tiled as on the dome and written out as it is: Butterchurn's output is
// already display-encoded. Alpha thins the rim, so the disc never ends on a hard line, and
// with the room showing it thins the dark parts of the ground too.
const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D map;
  uniform float room;
  varying vec2 vSkin;
  varying float vShade;
  varying float vFade;
  ${ROOM_ALPHA_GLSL}
  void main() {
    vec2 mirrored = 1.0 - abs(1.0 - mod(vSkin, 2.0));
    vec3 colour = texture2D(map, mirrored).rgb * vShade;
    gl_FragColor = vec4(colour, vFade * roomAlpha(colour, room));
  }
`;

/** A ground of sound: the newest waveform at the viewer's feet, older sound rolling out to the horizon. */
export const createTerrainScene: SceneFactory = ({ texture, waveform }, { tilesAcross, tilesDown }) => {
  const sky = createDomeMesh(texture, new THREE.Vector2(tilesAcross, tilesDown), SKY_BRIGHTNESS);

  const disc = buildTerrainDisc(TERRAIN_SPOKES, TERRAIN_RINGS);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(disc.positions, 3));
  geometry.setAttribute("history", new THREE.BufferAttribute(disc.history, 2));
  geometry.setAttribute("rowSpacing", new THREE.BufferAttribute(disc.rowSpacings, 1));
  geometry.setIndex(new THREE.BufferAttribute(disc.indices, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: texture },
      waveform: { value: waveform },
      newestRow: { value: waveform.offset.y },
      room: { value: 0 },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    // Seen only from above, but a tall ridge can show its far side.
    side: THREE.DoubleSide,
    // Blended for the fade at the rim, and depth-tested (the default) because a tall ridge
    // hides the ground behind it. Nothing else in the scene writes depth: the sky is drawn
    // first without it.
    transparent: true,
    // three.js draws a blended two-sided mesh twice, back faces then front, to help the two
    // sort. The ground needs no such help (the depth buffer orders it) and the second pass
    // would run every vertex's texture lookups again, so it is drawn once.
    forceSinglePass: true,
  });
  const ground = new THREE.Mesh(geometry, material);
  ground.frustumCulled = false;
  ground.position.y = -GROUND_DROP_M;

  // The ground stays where it was when the scene came in, so walking or leaning moves over it;
  // the sky follows the head like the dome, so it stays infinitely far away.
  const anchored = new THREE.Group();
  anchored.add(ground);
  const object = new THREE.Group();
  object.add(sky.mesh, anchored);
  const anchor = createAnchor(object, anchored);

  return {
    name: "terrain",
    object,
    update(frame) {
      anchor(frame);
      sky.mesh.position.copy(frame.head);
      sky.setRoom(frame.room);
      // The ground is blended already (for its rim), so the room amount is all it needs.
      material.uniforms.room.value = frame.room;
      // A custom shader does not get the texture's offset applied for it: see waveform.ts.
      material.uniforms.newestRow.value = waveform.offset.y;
    },
    dispose() {
      sky.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
};
