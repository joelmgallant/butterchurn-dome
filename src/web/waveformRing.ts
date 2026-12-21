/** The pure half of the waveform history: no three.js here, so it is tested on its own. */

export const WAVEFORM_SAMPLES = 128;
export const WAVEFORM_ROWS = 64;
/** A waveform byte at rest: the middle of the range. */
export const WAVEFORM_REST = 128;

/**
 * How far along the texture's v axis the oldest row sits from the newest. A scene keeps its
 * lookups between 0 (newest) and this: any further and linear filtering starts to blend the
 * oldest row into the newest across the ring's seam.
 */
export const OLDEST_ROW_V = (WAVEFORM_ROWS - 1) / WAVEFORM_ROWS;

/**
 * One history row from one mono waveform (1024 samples on the wire, so eight per output).
 *
 * Each output is the mean of its inputs, rounded. The mean is a box filter: it removes what
 * the 128 samples could not represent anyway, where keeping every eighth sample would alias
 * hiss into random spikes and taking the peak would turn that hiss into a permanent ridge.
 *
 * The wire format guarantees the length, but a different one is spread over the whole row
 * (the buckets scale with it, each holding at least one sample) and never read out of range.
 */
export function reduceWaveform(mono: Uint8Array, row: Uint8Array = new Uint8Array(WAVEFORM_SAMPLES)): Uint8Array {
  if (mono.length === 0) return row.fill(WAVEFORM_REST);
  for (let sample = 0; sample < row.length; sample++) {
    const start = Math.floor((sample * mono.length) / row.length);
    const end = Math.max(start + 1, Math.floor(((sample + 1) * mono.length) / row.length));
    let sum = 0;
    for (let index = start; index < end; index++) sum += mono[index];
    row[sample] = Math.round(sum / (end - start));
  }
  return row;
}

/**
 * The history is a ring, because only one row may be uploaded per frame and shifting every
 * row down would touch them all. Each new row goes just below the newest, wrapping round, so
 * that going up from the newest row (and round) always meets older and older sound.
 */
export function rowWrittenNext(newestRow: number): number {
  return (newestRow + WAVEFORM_ROWS - 1) % WAVEFORM_ROWS;
}

/** The newest row once this many rows have been written; row 0 before any. */
export function newestRowAfter(pushCount: number): number {
  return (WAVEFORM_ROWS - (pushCount % WAVEFORM_ROWS)) % WAVEFORM_ROWS;
}

/** The row written `age` pushes before the newest (0 is the newest, 63 the oldest). */
export function rowAtAge(newestRow: number, age: number): number {
  return (newestRow + age) % WAVEFORM_ROWS;
}

/** The v coordinate of the centre of the newest row: what the texture's offset.y is kept at. */
export function newestRowOffset(newestRow: number): number {
  return (newestRow + 0.5) / WAVEFORM_ROWS;
}

/**
 * three.js r187 measures a texture update range in components and assumes four per pixel
 * whatever the format (WebGLTextures.updateTexture), so one row of this one-byte-per-pixel
 * texture is described as if it were RGBA. It then uploads the range as a single
 * one-pixel-high texSubImage2D, which is exactly a row.
 */
const RANGE_COMPONENTS_PER_PIXEL = 4;

/** The range to hand `texture.addUpdateRange` so that only this row is uploaded. */
export function rowUpdateRange(row: number): { start: number; count: number } {
  const count = WAVEFORM_SAMPLES * RANGE_COMPONENTS_PER_PIXEL;
  return { start: row * count, count };
}

/**
 * What to send to the GPU for the row just written. three.js uploads a texture only when
 * something draws with it, and with update ranges pending it uploads only those. So the first
 * upload must be of everything, and so must the next one once a whole ring of rows has piled
 * up undrawn (another scene was showing): by then every row is stale, and the list of ranges
 * would otherwise grow for as long as the terrain stays off screen.
 */
export function uploadFor(pending: { wholeTexturePending: boolean; rowsPending: number }): "whole" | "row" {
  if (pending.wholeTexturePending) return "whole";
  return pending.rowsPending >= WAVEFORM_ROWS - 1 ? "whole" : "row";
}
