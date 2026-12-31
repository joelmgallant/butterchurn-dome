import type { AudioLevels } from "../src/web/scenes/types";

/**
 * What Butterchurn would report for a sound, for tests: each band divided by its own running
 * average, as AudioLevels in vendor/butterchurn.js works it out (0.992 of the average kept
 * each frame at 30 frames a second, and every band at 1 once the average is next to nothing).
 */
export function createButterchurnModel(framesPerSecond: number, startingLoudness = 1) {
  const kept = 0.992 ** (30 / framesPerSecond);
  let average = startingLoudness;
  /** The levels for one frame of sound this loud, the same in every band. */
  return function hear(loudness: number): AudioLevels {
    average = average * kept + loudness * (1 - kept);
    const level = average < 0.001 ? 1 : loudness / average;
    return { bass: level, mid: level, treble: level };
  };
}

/** A kick drum's loudness over a beat: a hit that dies away, averaging 1 over the beat. */
export function beatLoudness(seconds: number, beatSeconds = 0.5): number {
  const decay = 6;
  const phase = (seconds % beatSeconds) / beatSeconds;
  return (Math.exp(-decay * phase) * decay) / (1 - Math.exp(-decay));
}
