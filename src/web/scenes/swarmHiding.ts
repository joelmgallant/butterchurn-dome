import { glslFloat } from "./formations/shared";

/**
 * Hiding: a point behind a real object is not drawn. The headset gives a depth picture of the
 * real room for each eye; the swarm's fragment shader looks the real depth up at each pixel
 * and fades the point out as it goes behind it. Plain functions here are the reference
 * HIDING_GLSL is written from: change them together.
 *
 * three.js has a full-screen mesh of its own that writes the same depth into the depth buffer
 * for every scene. It is kept invisible (see depthReader.ts), because it would change scenes
 * that test depth; the swarm tests no depth at all, so it does the comparison itself.
 */

/** A point this far behind the real surface is fully hidden; level with it, fully shown. A first guess. */
export const HIDE_SOFT_EDGE_M = 0.05;
/** Depth is never read as nearer the far end than this, so the furthest reading is far away and not a division by nothing. */
const LEAST_DEPTH_LEFT = 1e-6;

/**
 * How far away, in metres, a depth-buffer value (0 at near, 1 at far) is. This is the mapping
 * three.js assumes of the headset's depth picture when it writes it straight into the depth
 * buffer, with the near and far it took from the depth data. `far` may be Infinity, which the
 * headset reports: near / far is then 0.
 */
export function metresFromDepth(depth: number, near: number, far: number): number {
  return near / Math.max(LEAST_DEPTH_LEFT, 1 - depth * (1 - near / far));
}

/**
 * How much of a point shows, given how far away it is and how far away the real room is at
 * that pixel: all of it in front, fading across the soft edge, none of it behind. `hideAmount`
 * is how much the rule applies (see hideAmount()); at 0 the point is always fully shown.
 */
export function shownBehind(pointMetres: number, realMetres: number, hideAmount: number): number {
  const behind = Math.min(1, Math.max(0, (pointMetres - realMetres) / HIDE_SOFT_EDGE_M));
  return 1 - hideAmount * behind;
}

/**
 * How much hiding applies: the room amount, so it fades with the room toggle, when hiding is
 * on and there is a depth picture. At 0 the swarm is exactly as without it.
 */
export function hideAmount(room: number, hide: boolean, depthLive: boolean): number {
  return hide && depthLive ? room : 0;
}

// The vertex shader's part: how far ahead of the eye the point is, in metres, for every pixel of it.
export const HIDING_VERTEX_GLSL = /* glsl */ `
  varying float vMetresAhead;
`;

// The fragment shader's part. The lookup is three.js's own (WebXRDepthSensing.js): an array
// texture with a layer per eye, the eye picked by which part of the frame the pixel is in.
// roomDepthRange is near and near / far, as metresFromDepth() uses them.
export const HIDING_GLSL = /* glsl */ `
  uniform sampler2DArray roomDepth;
  uniform vec2 roomDepthEyeSize;
  uniform vec2 roomDepthRange;
  // hideAmount(), worked out once per frame on the processor.
  uniform float hideAmount;
  varying float vMetresAhead;

  float metresFromDepth(float depth) {
    return roomDepthRange.x / max(${glslFloat(LEAST_DEPTH_LEFT)}, 1.0 - depth * (1.0 - roomDepthRange.y));
  }

  float shownBehind(float pointMetres, float realMetres) {
    float behind = clamp((pointMetres - realMetres) / ${glslFloat(HIDE_SOFT_EDGE_M)}, 0.0, 1.0);
    return 1.0 - hideAmount * behind;
  }

  // No lookup at all while the amount is 0: with the room not showing, hiding costs nothing.
  float shownInRoom() {
    if (hideAmount <= 0.0) return 1.0;
    vec2 coord = gl_FragCoord.xy / roomDepthEyeSize;
    float eye = coord.x >= 1.0 ? 1.0 : 0.0;
    float depth = texture(roomDepth, vec3(coord.x - eye, coord.y, eye)).r;
    return shownBehind(vMetresAhead, metresFromDepth(depth));
  }
`;
