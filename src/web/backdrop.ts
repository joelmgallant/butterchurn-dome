import * as THREE from "three";

/**
 * Far enough out to be behind everything a scene draws, and inside the far plane. The backdrop
 * tests depth without writing it, so a solid scene (the shards) covers it whichever of the two
 * is drawn first; nearer than the scene and untested, it would black the shards out for the
 * length of a fade, because blended objects are drawn after solid ones.
 */
const RADIUS_M = 50;
/** Below every scene's own render order, so nothing a scene draws can land under it. */
const BACKDROP_RENDER_ORDER = -1000;

// A material of our own, not MeshBasicMaterial: three.js compiles that one differently when it
// is opaque, so going between solid and see-through would mean a shader compile mid-fade.
const VERTEX_SHADER = /* glsl */ `
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENT_SHADER = /* glsl */ `
  uniform float opacity;
  void main() {
    gl_FragColor = vec4(0.0, 0.0, 0.0, opacity);
  }
`;

/**
 * "Full VR" inside a mixed-reality session: a black sphere around the head, parented to the
 * camera and drawn before the scene. Its opacity is the one number that says how much of the
 * real room shows behind the scene.
 */
export function createBackdrop() {
  const uniforms = { opacity: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(RADIUS_M, 16, 12), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = BACKDROP_RENDER_ORDER;

  return {
    mesh,
    /** 0 is solid black behind the scene, 1 is the room with no backdrop drawn at all. */
    setRoomAmount(amount: number) {
      const opacity = 1 - Math.min(1, Math.max(0, amount));
      uniforms.opacity.value = opacity;
      // Solid black is drawn as an opaque object: first, and with no blending to pay for.
      material.transparent = opacity < 1;
      mesh.visible = opacity > 0;
    },
  };
}
