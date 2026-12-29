import { mirroredTextureCoordinate } from "./particleLayout";
import { seededRandom } from "./seededRandom";

export interface OrbLayoutOptions {
  count: number;
  /** Mirrored copies of the frame round the orb. Even, so the picture has no seam. */
  tilesAcross: number;
  /** Mirrored copies from the top of the orb to the bottom. */
  tilesDown: number;
  seed: number;
}

export interface OrbLayout {
  /** Three numbers per point: where on the unit sphere it sits. The shader gives it a radius. */
  directions: Float32Array;
  /** Two numbers per point, both within 0..1: where in the MilkDrop frame the point takes its colour. */
  frameCoordinates: Float32Array;
}

/**
 * Points scattered evenly over the unit sphere, the same on every load. An even spread in
 * height and in angle is exactly uniform over the sphere, so no part of the orb is thinner
 * than another, the poles included. Each point takes its colour from where its direction
 * falls in the frame, as the particle cloud does, so the orb shows the picture wrapped round it.
 */
export function createOrbLayout({ count, tilesAcross, tilesDown, seed }: OrbLayoutOptions): OrbLayout {
  const random = seededRandom(seed);
  const directions = new Float32Array(count * 3);
  const frameCoordinates = new Float32Array(count * 2);
  for (let point = 0; point < count; point++) {
    const height = 1 - 2 * random();
    const angle = 2 * Math.PI * random();
    const ringRadius = Math.sqrt(1 - height * height);
    const x = ringRadius * Math.cos(angle);
    const z = ringRadius * Math.sin(angle);
    directions[point * 3] = x;
    directions[point * 3 + 1] = height;
    directions[point * 3 + 2] = z;
    const { across, down } = mirroredTextureCoordinate(x, height, z, tilesAcross, tilesDown);
    frameCoordinates[point * 2] = across;
    frameCoordinates[point * 2 + 1] = down;
  }
  return { directions, frameCoordinates };
}
