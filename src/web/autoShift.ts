import { detectMoment, type MomentState } from "./moment";
import { FORMATION_NAMES, type AudioLevels, type FormationName } from "./scenes/types";

/**
 * The swarm changing shape on its own at a big musical moment. It only ever goes from one
 * formation to another: it never takes the viewer into the swarm or out of it, and it shows
 * nothing in the headset but the shift itself.
 */

/** A formation other than the one showing, each as likely as the next. `random` gives 0 up to 1. */
export function otherFormation(current: FormationName, random: () => number): FormationName {
  const others = FORMATION_NAMES.filter((name) => name !== current);
  return others[Math.min(others.length - 1, Math.floor(random() * others.length))];
}

/**
 * One frame. `resting` is the formation showing with nothing else going on (no fade, no shift
 * running), or null. The detector listens on every frame whatever is showing, so its own
 * minimum gap is counted from the last big moment heard, not the last one acted on.
 */
export function autoShiftStep(
  state: MomentState,
  levels: AudioLevels,
  deltaSeconds: number,
  resting: FormationName | null,
  random: () => number,
): { state: MomentState; shiftTo: FormationName | null } {
  const heard = detectMoment(state, levels, deltaSeconds);
  return { state: heard.state, shiftTo: heard.moment && resting ? otherFormation(resting, random) : null };
}
