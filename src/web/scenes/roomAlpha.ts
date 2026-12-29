import type * as THREE from "three";

/**
 * See-through by brightness, for the scenes that fill the view (dome, tunnel, terrain). With
 * the room showing, a scene's alpha is its brightest colour channel: bright parts glow over
 * the room and dark parts show it. In full VR (`room` 0) the alpha is 1 and nothing changes.
 * One chunk shared by the three shaders, so they cannot drift apart.
 */
export const ROOM_ALPHA_GLSL = /* glsl */ `
  float roomAlpha(vec3 colour, float room) {
    float brightest = clamp(max(colour.r, max(colour.g, colour.b)), 0.0, 1.0);
    return mix(1.0, brightest, room);
  }
`;

/** The same maths as the shader chunk, here so it is tested without a GPU. */
export function roomAlpha(colour: readonly [number, number, number], room: number): number {
  const brightest = Math.min(1, Math.max(0, ...colour));
  return 1 + (brightest - 1) * room;
}

/**
 * Hands the room amount to a material whose shader uses the chunk through a `room` uniform.
 * The material blends only while some of the room shows, so full VR costs nothing extra.
 */
export function showRoomThrough(material: THREE.ShaderMaterial, room: number): void {
  material.uniforms.room.value = room;
  material.transparent = room > 0;
}
