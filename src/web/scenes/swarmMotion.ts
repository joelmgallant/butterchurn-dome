import { smoothedBass } from "./particlePulse";
import type { AudioLevels } from "./types";

/** The three bands as the swarm uses them: smoothed, each about 1.0 at average loudness. */
export interface SwarmAudio {
  bass: number;
  mid: number;
  treble: number;
}

export const AVERAGE_AUDIO: Readonly<SwarmAudio> = Object.freeze({ bass: 1, mid: 1, treble: 1 });

/**
 * One frame of smoothing. Bass keeps the pulse the particle scenes always had: quick up, so a
 * beat lands on the beat, and slower down. Nothing uses the other two bands yet.
 */
export function smoothAudio(previous: SwarmAudio, levels: AudioLevels, delta: number): SwarmAudio {
  return { ...previous, bass: smoothedBass(previous.bass, levels.bass, delta) };
}
