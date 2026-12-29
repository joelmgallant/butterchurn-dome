import * as THREE from "three";
import {
  WAVEFORM_REST,
  WAVEFORM_ROWS,
  WAVEFORM_SAMPLES,
  newestRowAfter,
  newestRowOffset,
  reduceWaveform,
  rowUpdateRange,
  rowWrittenNext,
  uploadFor,
} from "./waveformRing";

/**
 * The audio history scenes sample: 128 samples across (u), 64 rows of history (v), one byte
 * each with 128 as rest. Silent until it is fed; `push` adds one row per frame.
 *
 * NEWEST ROW FIRST, and how a scene gets that. The rows are a ring (see waveformRing.ts), so
 * the newest one moves. `texture.offset.y` is kept at the centre of the newest row and the
 * texture repeats in v, so a lookup at
 *
 *     vec2(u, age + offset.y)        with age from 0.0 to OLDEST_ROW_V
 *
 * reads the newest row at age 0 and older sound as age grows (one row per 1/64). three.js
 * applies `offset` only in its built-in materials: a custom shader must copy
 * `inputs.waveform.offset.y` into a uniform of its own in every `update`.
 *
 * Filtering is linear both ways, so a lookup between two rows blends them and the surface a
 * scene builds is smooth. Because v repeats, the same filtering blends the oldest row into the
 * newest just past the end of the ring; a scene that stays within OLDEST_ROW_V never samples
 * that band, so no seam travels through it. u is clamped: a row does not wrap.
 */
export function createWaveformHistory() {
  const samples = new Uint8Array(WAVEFORM_SAMPLES * WAVEFORM_ROWS).fill(WAVEFORM_REST);
  const texture = new THREE.DataTexture(samples, WAVEFORM_SAMPLES, WAVEFORM_ROWS, THREE.RedFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  let newestRow = newestRowAfter(0);
  texture.offset.y = newestRowOffset(newestRow);

  // Cleared when three.js has uploaded the texture, which it does only when something draws it.
  let wholeTexturePending = true;
  texture.needsUpdate = true;
  texture.onUpdate = () => {
    wholeTexturePending = false;
  };

  return {
    texture,
    /** Adds one frame's mono waveform as the newest row. Call once per frame. */
    push(mono: Uint8Array) {
      newestRow = rowWrittenNext(newestRow);
      const rowStart = newestRow * WAVEFORM_SAMPLES;
      reduceWaveform(mono, samples.subarray(rowStart, rowStart + WAVEFORM_SAMPLES));
      texture.offset.y = newestRowOffset(newestRow);
      if (uploadFor({ wholeTexturePending, rowsPending: texture.updateRanges.length }) === "whole") {
        // No ranges means everything: see uploadFor.
        texture.clearUpdateRanges();
        wholeTexturePending = true;
      } else {
        const { start, count } = rowUpdateRange(newestRow);
        texture.addUpdateRange(start, count);
      }
      texture.needsUpdate = true;
    },
  };
}
