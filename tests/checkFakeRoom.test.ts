import { describe, expect, it } from "vitest";
import { FAKE_ROOM_VIEWS, roomEffectProblems } from "../scripts/checkFakeRoom.mjs";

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

  it("opens each formation with the shared texture and again in copy mode", () => {
    const copies = FAKE_ROOM_VIEWS.filter((view) => new URLSearchParams(view).get("copy") === "1");
    const shared = FAKE_ROOM_VIEWS.filter((view) => !new URLSearchParams(view).has("copy"));
    expect(copies).toHaveLength(shared.length);
    expect(copies.map((view) => view.replace("&copy=1", ""))).toEqual(shared);
  });
});

describe("roomEffectProblems", () => {
  const HIDING = { effect: "hiding", where: "behind the pillar", off: "hide=0" };
  const unchanged = { roomShowing: 98_000, roomHidden: 100_000 };

  it("has nothing to say when the room showing leaves far fewer pixels lit with the effect, and as many without", () => {
    expect(roomEffectProblems(HIDING, { roomShowing: 40_000, roomHidden: 100_000 }, unchanged)).toEqual([]);
  });

  it("compares each page with itself, so one page being many times brighter than the other does not matter", () => {
    const bright = { roomShowing: 400_000, roomHidden: 1_000_000 };
    expect(roomEffectProblems(HIDING, bright, { roomShowing: 9000, roomHidden: 9100 })).toEqual([]);
    expect(roomEffectProblems(HIDING, { roomShowing: 4000, roomHidden: 10_000 }, { roomShowing: 990_000, roomHidden: 1_000_000 })).toEqual([]);
  });

  it("fails when the effect leaves as many pixels lit as the page without it does, or nearly", () => {
    expect(roomEffectProblems(HIDING, unchanged, unchanged)).toHaveLength(1);
    const [problem] = roomEffectProblems(HIDING, { roomShowing: 90_000, roomHidden: 100_000 }, unchanged);
    expect(problem).toBe("hiding should leave fewer pixels lit behind the pillar: the room showing leaves 90% lit with it, 98% with hide=0");
  });

  it("fails when the page without the effect loses as much: something else is taking the points away", () => {
    const taken = { roomShowing: 40_000, roomHidden: 100_000 };
    expect(roomEffectProblems(HIDING, taken, taken)).toHaveLength(1);
  });

  it("fails, and says why, when either picture is too dark to compare on", () => {
    expect(roomEffectProblems(HIDING, { roomShowing: 0, roomHidden: 0 }, unchanged)[0]).toContain("too little is lit to measure hiding on");
    expect(roomEffectProblems(HIDING, { roomShowing: 40_000, roomHidden: 100_000 }, { roomShowing: 10, roomHidden: 500 })[0]).toContain("too little is lit");
  });

  it("names the effect it was measuring", () => {
    const landing = { effect: "landing", where: "beyond the wall", off: "land=0" };
    expect(roomEffectProblems(landing, unchanged, unchanged)[0]).toContain("landing should leave fewer pixels lit beyond the wall");
    expect(roomEffectProblems(landing, unchanged, unchanged)[0]).toContain("with land=0");
  });
});
