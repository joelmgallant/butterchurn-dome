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

  it("opens each formation with the shared texture and again in copy mode", () => {
    const copies = FAKE_ROOM_VIEWS.filter((view) => new URLSearchParams(view).get("copy") === "1");
    const shared = FAKE_ROOM_VIEWS.filter((view) => !new URLSearchParams(view).has("copy"));
    expect(copies).toHaveLength(shared.length);
    expect(copies.map((view) => view.replace("&copy=1", ""))).toEqual(shared);
  });
});

describe("hidingProblems", () => {
  const unchanged = { roomShowing: 98_000, roomHidden: 100_000 };

  it("has nothing to say when the room showing leaves far fewer pixels lit with hiding, and as many with hide=0", () => {
    expect(hidingProblems({ roomShowing: 40_000, roomHidden: 100_000 }, unchanged)).toEqual([]);
  });

  it("compares each page with itself, so one page being many times brighter than the other does not matter", () => {
    expect(hidingProblems({ roomShowing: 400_000, roomHidden: 1_000_000 }, { roomShowing: 9000, roomHidden: 9100 })).toEqual([]);
    expect(hidingProblems({ roomShowing: 4000, roomHidden: 10_000 }, { roomShowing: 990_000, roomHidden: 1_000_000 })).toEqual([]);
  });

  it("fails when hiding leaves as many pixels lit as hide=0 does, or nearly", () => {
    expect(hidingProblems(unchanged, unchanged)).toHaveLength(1);
    expect(hidingProblems({ roomShowing: 90_000, roomHidden: 100_000 }, unchanged)[0]).toContain("90% lit with it, 98% with hide=0");
  });

  it("fails when hide=0 hides as much as hiding does: something other than hiding is taking the points away", () => {
    const hidden = { roomShowing: 40_000, roomHidden: 100_000 };
    expect(hidingProblems(hidden, hidden)).toHaveLength(1);
  });

  it("fails, and says why, when either picture is too dark to compare on", () => {
    expect(hidingProblems({ roomShowing: 0, roomHidden: 0 }, unchanged)[0]).toContain("too little is lit");
    expect(hidingProblems({ roomShowing: 40_000, roomHidden: 100_000 }, { roomShowing: 10, roomHidden: 500 })[0]).toContain("too little is lit");
  });
});
