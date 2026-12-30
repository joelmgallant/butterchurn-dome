import { describe, expect, it } from "vitest";
import { FORMATIONS, SCENE_ORDER } from "../scripts/sceneNames.mjs";
import { FORMATION_NAMES, SCENE_NAMES } from "../src/web/scenes/types";

describe("the scene names the plain scripts carry", () => {
  it("are the page's own, in the same order, so the page check and the frame-rate log know every scene", () => {
    expect(SCENE_ORDER).toEqual([...SCENE_NAMES]);
    expect(FORMATIONS).toEqual([...FORMATION_NAMES]);
  });
});
