import { seededRandom } from "./seededRandom";

export interface ParticleLayoutOptions {
  count: number;
  /** Nothing is nearer the centre than this, which keeps points out of the viewer's face. */
  innerRadius: number;
  /** Nothing is further than this. The spread between the two radii is the cloud's depth. */
  outerRadius: number;
  /** Mirrored copies of the frame around the horizon. Even, so the picture has no seam behind the viewer. */
  tilesAcross: number;
  /** Mirrored copies from straight up to straight down. */
  tilesDown: number;
  seed: number;
}

export interface ParticleLayout {
  /** Three numbers per point, relative to the centre of the shell. */
  positions: Float32Array;
  /** Two numbers per point, both within 0..1: where in the MilkDrop frame the point takes its colour. */
  textureCoordinates: Float32Array;
}

/** A triangle wave over the tiles: 0..1 and back, so neighbouring tiles meet on matching edges. */
function mirrored(tiled: number): number {
  return 1 - Math.abs(1 - (tiled % 2));
}

/**
 * Where in the frame a direction takes its colour: the dome's mirrored tiling over longitude
 * and latitude. Distance plays no part, so every point along one line of sight from the
 * centre has the same colour and the cloud as a whole shows the picture wrapped round the
 * viewer, with the depth of the shell making it 3D. The mirroring is done here, so the
 * result is always within the frame and the texture's clamped edges are never reached.
 */
export function mirroredTextureCoordinate(
  x: number,
  y: number,
  z: number,
  tilesAcross: number,
  tilesDown: number,
): { across: number; down: number } {
  const distance = Math.hypot(x, y, z);
  // Measured from straight ahead (-Z), so the wrap-round falls behind the viewer.
  const turnsAround = (Math.atan2(x, -z) + Math.PI) / (2 * Math.PI);
  const fromTopToBottom = Math.acos(Math.min(1, Math.max(-1, y / distance))) / Math.PI;
  return { across: mirrored(turnsAround * tilesAcross), down: mirrored(fromTopToBottom * tilesDown) };
}

/**
 * Points scattered through a shell around the origin, the same on every load. Directions are
 * uniform over the sphere (an even spread in height and in angle is exactly that), so no part
 * of the view is thinner than another, the poles included. Distances are even between the
 * two radii, not even by volume: that puts as many points near as far, and the near ones are
 * what give the parallax.
 */
export function createParticleLayout(options: ParticleLayoutOptions): ParticleLayout {
  const { count, innerRadius, outerRadius, tilesAcross, tilesDown, seed } = options;
  const random = seededRandom(seed);
  const positions = new Float32Array(count * 3);
  const textureCoordinates = new Float32Array(count * 2);
  for (let point = 0; point < count; point++) {
    const height = 1 - 2 * random();
    const angle = 2 * Math.PI * random();
    const distance = innerRadius + (outerRadius - innerRadius) * random();
    const ringRadius = Math.sqrt(1 - height * height);
    const x = distance * ringRadius * Math.cos(angle);
    const y = distance * height;
    const z = distance * ringRadius * Math.sin(angle);
    positions[point * 3] = x;
    positions[point * 3 + 1] = y;
    positions[point * 3 + 2] = z;
    const { across, down } = mirroredTextureCoordinate(x, y, z, tilesAcross, tilesDown);
    textureCoordinates[point * 2] = across;
    textureCoordinates[point * 2 + 1] = down;
  }
  return { positions, textureCoordinates };
}
