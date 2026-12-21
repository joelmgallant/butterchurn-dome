import { OLDEST_ROW_V, WAVEFORM_ROWS, WAVEFORM_SAMPLES } from "../waveformRing";

/**
 * Mesh density. One ring per history row and one spoke per waveform sample (read there and
 * back) puts every vertex exactly on a texel, so a ridge keeps its height as it travels out
 * instead of flickering between rings. The headset tuning pass can lower the spokes; each
 * vertex costs two texture lookups.
 */
export const TERRAIN_SPOKES = 2 * (WAVEFORM_SAMPLES - 1);
export const TERRAIN_RINGS = WAVEFORM_ROWS - 1;

/** How far below the viewer's head the ground lies: a floor whether standing, seated or on the flat page. */
export const GROUND_DROP_M = 1.5;

/** The rim of the disc: from head height it lies about four degrees below the horizon. */
export const RIM_RADIUS_M = 20;

/** How much of the way to the rim the rings would cover if they kept their spacing at the centre. */
const NEAR_SHARE = 0.25;

/**
 * How far out a ring lies, for its position between the centre (0) and the rim (1). Rings
 * widen with distance, as perspective shrinks them, but keep a real width at the centre:
 * spacing them evenly by viewing angle packed a third of the history into the first metre,
 * where one row to the next became a cliff.
 */
export function ringRadius(ringFraction: number): number {
  return RIM_RADIUS_M * (NEAR_SHARE * ringFraction + (1 - NEAR_SHARE) * ringFraction ** 3);
}

/**
 * Metres from one history row to the next at this ring. Ridge height is scaled by it, so the
 * slope between two rows is the same near and far.
 */
export function rowSpacing(ringFraction: number): number {
  const radiusPerFraction = RIM_RADIUS_M * (NEAR_SHARE + 3 * (1 - NEAR_SHARE) * ringFraction ** 2);
  return radiusPerFraction / (WAVEFORM_ROWS - 1);
}

/**
 * The waveform u coordinate for a direction around the circle (0 is straight ahead, 1 a full
 * turn). The row is read forwards over the first half turn and backwards over the second, so
 * the ground meets itself wherever the angle wraps. It stays on the sample centres, where the
 * mirror is exact.
 */
export function mirroredSample(aroundFraction: number): number {
  const turn = aroundFraction - Math.floor(aroundFraction);
  const mirrored = 1 - Math.abs(1 - turn * 2);
  return (0.5 + mirrored * (WAVEFORM_SAMPLES - 1)) / WAVEFORM_SAMPLES;
}

export interface TerrainDisc {
  /** x, y, z per vertex: a flat disc in the XZ plane, centred on the origin. */
  positions: Float32Array;
  /** Per vertex, where it reads the waveform history: u along the row, v from newest (0) to oldest. */
  history: Float32Array;
  /** Per vertex, the metres between history rows at its ring. */
  rowSpacings: Float32Array;
  indices: Uint32Array;
}

/**
 * A polar grid, so the ground looks the same whichever way the viewer faces. The innermost
 * ring is a single point repeated: the shader holds the centre flat, so the triangles that
 * collapse there cost nothing and there is no pole to pinch. The last spoke joins the first
 * directly, with no duplicated seam, which the mirrored u makes possible.
 */
export function buildTerrainDisc(spokes: number, rings: number): TerrainDisc {
  const vertexCount = (rings + 1) * spokes;
  const positions = new Float32Array(vertexCount * 3);
  const history = new Float32Array(vertexCount * 2);
  const rowSpacings = new Float32Array(vertexCount);
  for (let ring = 0; ring <= rings; ring++) {
    const radius = ringRadius(ring / rings);
    for (let spoke = 0; spoke < spokes; spoke++) {
      const vertex = ring * spokes + spoke;
      const angle = (spoke / spokes) * Math.PI * 2;
      positions[vertex * 3] = Math.sin(angle) * radius;
      positions[vertex * 3 + 2] = -Math.cos(angle) * radius;
      history[vertex * 2] = mirroredSample(spoke / spokes);
      history[vertex * 2 + 1] = (ring / rings) * OLDEST_ROW_V;
      rowSpacings[vertex] = rowSpacing(ring / rings);
    }
  }

  // Inner rings first: with the depth buffer on, near ground then hides far ground cheaply.
  const indices = new Uint32Array(rings * spokes * 6);
  let next = 0;
  for (let ring = 0; ring < rings; ring++) {
    for (let spoke = 0; spoke < spokes; spoke++) {
      const inner = ring * spokes + spoke;
      const innerNext = ring * spokes + ((spoke + 1) % spokes);
      const outer = inner + spokes;
      const outerNext = innerNext + spokes;
      indices.set([inner, outer, innerNext, innerNext, outer, outerNext], next);
      next += 6;
    }
  }
  return { positions, history, rowSpacings, indices };
}
