import type { ButterchurnBandLevels } from "../../vendor/butterchurn.js";
import type { AudioLevels } from "./scenes/types";

/** What Butterchurn itself reports in silence: every band at its average. */
export const NEUTRAL_LEVELS: Readonly<AudioLevels> = Object.freeze({ bass: 1, mid: 1, treble: 1 });

/**
 * A level that is not a usable number becomes the neutral 1, not 0: scenes scale sizes and
 * speeds by these, so 0 would make a scene collapse or freeze and NaN would poison a uniform.
 */
function usable(level: number): number {
  return Number.isFinite(level) ? Math.max(0, level) : 1;
}

/** The unsmoothed levels, so scenes move on the same beat the preset does. */
export function bandLevels(raw: ButterchurnBandLevels): AudioLevels {
  return { bass: usable(raw.bass), mid: usable(raw.mid), treble: usable(raw.treb) };
}
