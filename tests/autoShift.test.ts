import { describe, expect, it } from "vitest";
import { autoShiftStep, otherFormation } from "../src/web/autoShift";
import { RESTING_MOMENT, type MomentState } from "../src/web/moment";
import { FORMATION_NAMES } from "../src/web/scenes/types";

const FRAME = 1 / 90;
const LOUD = { bass: 3, mid: 3, treble: 3 };
/** Six seconds of quiet behind it and nothing recent: the next loud frames are a big moment. */
const ABOUT_TO_DROP: MomentState = {
  ...RESTING_MOMENT,
  level: 0.3,
  loudness: 0.3,
  average: 0.3,
  quietSeconds: 6,
  sinceMoment: 60,
};

/** Steps until the detector reports its moment, and returns what the step asked for on each frame. */
function drop(showing: Parameters<typeof autoShiftStep>[3], random: () => number = () => 0) {
  let state = ABOUT_TO_DROP;
  const asked: (string | null)[] = [];
  for (let frame = 0; frame < 90; frame++) {
    const step = autoShiftStep(state, LOUD, FRAME, showing, random);
    state = step.state;
    asked.push(step.shiftTo);
  }
  return asked.filter((formation) => formation !== null);
}

describe("otherFormation", () => {
  it("never chooses the formation already showing, whatever the random source gives", () => {
    for (const current of FORMATION_NAMES) {
      for (const roll of [0, 0.1249, 0.125, 0.5, 0.874, 0.999999, 1]) {
        const chosen = otherFormation(current, () => roll);
        expect(chosen).not.toBe(current);
        expect(FORMATION_NAMES).toContain(chosen);
      }
    }
  });

  it("can reach every other formation, each as likely as the next", () => {
    for (const current of FORMATION_NAMES) {
      const others = FORMATION_NAMES.filter((name) => name !== current);
      const chosen = others.map((_name, index) => otherFormation(current, () => (index + 0.5) / others.length));
      expect(chosen).toEqual(others);
    }
  });

  it("is decided by the random source alone, so it can be tested", () => {
    expect(otherFormation("orb", () => 0.3)).toBe(otherFormation("orb", () => 0.3));
  });
});

describe("autoShiftStep", () => {
  it("asks for a different formation, once, on a big moment while a formation is showing", () => {
    expect(drop("orb")).toEqual([otherFormation("orb", () => 0)]);
    expect(drop("orb", () => 0.99)).toEqual([otherFormation("orb", () => 0.99)]);
  });

  it("asks for nothing while no formation is at rest: another scene, a fade, or a shift already running", () => {
    expect(drop(null)).toEqual([]);
  });

  it("asks for nothing while the music gives it no big moment", () => {
    const step = autoShiftStep(RESTING_MOMENT, { bass: 1, mid: 1, treble: 1 }, FRAME, "orb", () => 0);
    expect(step.shiftTo).toBeNull();
  });

  it("keeps listening while it cannot shift, so a moment then is spent and not saved up", () => {
    let state = ABOUT_TO_DROP;
    for (let frame = 0; frame < 90; frame++) state = autoShiftStep(state, LOUD, FRAME, null, () => 0).state;
    expect(state.sinceMoment).toBeLessThan(1);
    expect(autoShiftStep(state, LOUD, FRAME, "orb", () => 0).shiftTo).toBeNull();
  });
});
