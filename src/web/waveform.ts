import * as THREE from "three";

export const WAVEFORM_SAMPLES = 128;
export const WAVEFORM_ROWS = 64;
/** A waveform byte at rest: the middle of the range. */
const SILENCE = 128;

/** The audio history scenes sample: one row per frame, newest first. Silent until it is fed. */
export function createWaveformHistory() {
  const samples = new Uint8Array(WAVEFORM_SAMPLES * WAVEFORM_ROWS).fill(SILENCE);
  const texture = new THREE.DataTexture(samples, WAVEFORM_SAMPLES, WAVEFORM_ROWS, THREE.RedFormat, THREE.UnsignedByteType);
  texture.needsUpdate = true;
  return { texture };
}
