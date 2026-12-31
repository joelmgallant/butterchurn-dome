import { describe, expect, it } from "vitest";
import { FAKE_ROOM_VIEWS, hidingProblems } from "../scripts/checkFakeRoom.mjs";

describe("FAKE_ROOM_VIEWS", () => {
  it("opens every view in the fake room with the room showing, and holds the scene and formation still", () => {
    expect(FAKE_ROOM_VIEWS.length).toBeGreaterThan(0);
    for (const view of FAKE_ROOM_VIEWS) {
      const asked = new URLSearchParams(view);
      expect(asked.get("fakeroom")).toBe("1");
      expect(asked.get("room")).toBe("1");
      expect(asked.get("auto")).toBe("0");
      expect(asked.get("shift")).toBe("0");
    }
  });
});

describe("hidingProblems", () => {
  it("has nothing to say when fewer pixels are lit behind the pillar with hiding than without", () => {
    expect(hidingProblems(4000, 20_000)).toEqual([]);
  });

  it("fails when hiding leaves as many pixels lit, or more", () => {
    expect(hidingProblems(20_000, 20_000)).toHaveLength(1);
    expect(hidingProblems(25_000, 20_000)[0]).toContain("25000 lit with it, 20000 without");
  });

  it("fails, and says why, when the picture is too dark to compare on", () => {
    expect(hidingProblems(0, 0)[0]).toContain("too little is lit");
    expect(hidingProblems(10, 500)[0]).toContain("too little is lit");
  });
});
