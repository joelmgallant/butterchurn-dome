import { describe, expect, it } from "vitest";
import { RESUME_GAP_SECONDS, resumedAfterGap } from "../src/web/scenes/anchor";

describe("resumedAfterGap", () => {
  it("is true for the first update a scene ever gets", () => {
    expect(resumedAfterGap(null, 12)).toBe(true);
  });

  it("is false from one frame to the next, even a slow one", () => {
    expect(resumedAfterGap(12, 12 + 1 / 90)).toBe(false);
    expect(resumedAfterGap(12, 12 + RESUME_GAP_SECONDS)).toBe(false);
  });

  it("is true when the scene was not being drawn for a while", () => {
    expect(resumedAfterGap(12, 12 + RESUME_GAP_SECONDS + 0.01)).toBe(true);
  });
});
