import { describe, expect, it } from "vitest";
import { EMPTY_PADS, actionsFor, keyAction, keyPressAction, type PadSnapshot } from "../src/web/controls";

function pads(left: number[], right: number[]): PadSnapshot {
  const pressed = (indices: number[]) => Array.from({ length: 6 }, (_, index) => indices.includes(index));
  return { left: pressed(left), right: pressed(right) };
}

describe("actionsFor", () => {
  it("maps right A and right trigger to next", () => {
    expect(actionsFor(EMPTY_PADS, pads([], [4]))).toEqual(["random"]);
    expect(actionsFor(EMPTY_PADS, pads([], [0]))).toEqual(["random"]);
  });

  it("maps right B to previous and left X to the info panel", () => {
    expect(actionsFor(EMPTY_PADS, pads([], [5]))).toEqual(["prev"]);
    expect(actionsFor(EMPTY_PADS, pads([4], []))).toEqual(["toggleHud"]);
  });

  it("maps left Y to the next scene", () => {
    expect(actionsFor(EMPTY_PADS, pads([5], []))).toEqual(["nextScene"]);
  });

  it("maps the left trigger to the room toggle", () => {
    expect(actionsFor(EMPTY_PADS, pads([0], []))).toEqual(["toggleRoom"]);
  });

  it("toggles the room once for a trigger that stays held", () => {
    const held = pads([0], []);
    expect(actionsFor(held, held)).toEqual([]);
  });

  it("fires on press only, not while held or on release", () => {
    const held = pads([], [4]);
    expect(actionsFor(held, held)).toEqual([]);
    expect(actionsFor(held, EMPTY_PADS)).toEqual([]);
  });

  it("fires once when A and the trigger go down together", () => {
    expect(actionsFor(EMPTY_PADS, pads([], [0, 4]))).toEqual(["random"]);
  });

  it("ignores buttons with no mapping", () => {
    expect(actionsFor(EMPTY_PADS, pads([1, 2, 3], [1, 2, 3]))).toEqual([]);
  });
});

describe("keyAction", () => {
  it("maps the flat-page keys", () => {
    expect(keyAction("n")).toBe("random");
    expect(keyAction("ArrowRight")).toBe("random");
    expect(keyAction("P")).toBe("prev");
    expect(keyAction("ArrowLeft")).toBe("prev");
    expect(keyAction("h")).toBe("toggleHud");
    expect(keyAction("s")).toBe("nextScene");
    expect(keyAction("S")).toBe("nextScene");
    expect(keyAction("r")).toBe("toggleRoom");
    expect(keyAction("R")).toBe("toggleRoom");
    expect(keyAction("q")).toBeNull();
  });
});

describe("keyPressAction", () => {
  const press = { key: "s", repeat: false, ctrlKey: false, metaKey: false, altKey: false };

  it("maps a plain key press like keyAction", () => {
    expect(keyPressAction(press)).toBe("nextScene");
    expect(keyPressAction({ ...press, key: "n" })).toBe("random");
    expect(keyPressAction({ ...press, key: "q" })).toBeNull();
  });

  it("steps one scene for a held key, not one per key repeat", () => {
    expect(keyPressAction({ ...press, repeat: true })).toBeNull();
  });

  it("toggles the room once for a held key, not back and forth with every key repeat", () => {
    expect(keyPressAction({ ...press, key: "r" })).toBe("toggleRoom");
    expect(keyPressAction({ ...press, key: "r", repeat: true })).toBeNull();
  });

  it("still repeats the preset keys while held, as before", () => {
    expect(keyPressAction({ ...press, key: "n", repeat: true })).toBe("random");
  });

  it("leaves browser shortcuts such as Ctrl+S and Cmd+S alone", () => {
    expect(keyPressAction({ ...press, ctrlKey: true })).toBeNull();
    expect(keyPressAction({ ...press, metaKey: true })).toBeNull();
    expect(keyPressAction({ ...press, altKey: true })).toBeNull();
  });
});
