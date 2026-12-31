import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, parseConfig } from "../src/web/config";
import { SCENE_NAMES } from "../src/web/scenes/types";

describe("parseConfig", () => {
  it("uses the defaults for an empty query", () => {
    expect(parseConfig("")).toEqual(DEFAULT_CONFIG);
  });

  it("reads every parameter", () => {
    expect(parseConfig("?res=1536&tiles=2x1&copy=1&hud=1&scene=shards&auto=0&tunnel=fast&room=1&shift=0&streaks=0&land=0&hide=0&fakeroom=1")).toEqual({
      resolution: 1536,
      tilesAcross: 2,
      tilesDown: 1,
      copyMode: true,
      showHud: true,
      scene: "shards",
      autoScene: false,
      tunnelSpeed: "fast",
      showRoom: true,
      autoShift: false,
      streaks: false,
      land: false,
      hide: false,
      fakeRoom: true,
    });
  });

  it("clamps the resolution", () => {
    expect(parseConfig("?res=64").resolution).toBe(512);
    expect(parseConfig("?res=99999").resolution).toBe(4096);
  });

  it("falls back on values it cannot read", () => {
    expect(parseConfig("?res=big&tiles=wide&copy=0")).toEqual(DEFAULT_CONFIG);
    expect(parseConfig("?tiles=0x3")).toEqual(DEFAULT_CONFIG);
  });

  it("starts in the dome, changes scene with the song, and scrolls the tunnel slowly by default", () => {
    expect(DEFAULT_CONFIG).toMatchObject({ scene: "dome", autoScene: true, tunnelSpeed: "slow" });
  });

  it("reads each scene name, the swarm's formations among them, and falls back to the dome for an unknown one", () => {
    expect(SCENE_NAMES).toHaveLength(12);
    expect(parseConfig("?scene=galaxy").scene).toBe("galaxy");
    for (const name of SCENE_NAMES) {
      expect(parseConfig(`?scene=${name}`).scene).toBe(name);
    }
    expect(parseConfig("?scene=lasers").scene).toBe("dome");
    expect(parseConfig("?scene=Tunnel").scene).toBe("dome");
    expect(parseConfig("?scene=toString").scene).toBe("dome");
  });

  it("starts in full VR and shows the room from the start only with room=1", () => {
    expect(DEFAULT_CONFIG.showRoom).toBe(false);
    expect(parseConfig("?room=1").showRoom).toBe(true);
    expect(parseConfig("?room=0").showRoom).toBe(false);
    expect(parseConfig("?room=yes").showRoom).toBe(false);
  });

  it("turns the automatic scene change off only with auto=0", () => {
    expect(parseConfig("?auto=0").autoScene).toBe(false);
    expect(parseConfig("?auto=1").autoScene).toBe(true);
    expect(parseConfig("?auto=off").autoScene).toBe(true);
  });

  it("lets the swarm change formation on its own unless told shift=0", () => {
    expect(DEFAULT_CONFIG.autoShift).toBe(true);
    expect(parseConfig("?shift=0").autoShift).toBe(false);
    expect(parseConfig("?shift=1").autoShift).toBe(true);
    expect(parseConfig("?shift=off").autoShift).toBe(true);
    // The two switches are separate: one is about songs and scenes, the other about big moments.
    expect(parseConfig("?auto=0").autoShift).toBe(true);
    expect(parseConfig("?shift=0").autoScene).toBe(true);
  });

  it("draws streaks unless told streaks=0", () => {
    expect(DEFAULT_CONFIG.streaks).toBe(true);
    expect(parseConfig("?streaks=0").streaks).toBe(false);
    expect(parseConfig("?streaks=1").streaks).toBe(true);
    expect(parseConfig("?streaks=no").streaks).toBe(true);
  });

  it("reads the tunnel speed and falls back to slow", () => {
    expect(parseConfig("?tunnel=slow").tunnelSpeed).toBe("slow");
    expect(parseConfig("?tunnel=fast").tunnelSpeed).toBe("fast");
    expect(parseConfig("?tunnel=still").tunnelSpeed).toBe("still");
    expect(parseConfig("?tunnel=warp").tunnelSpeed).toBe("slow");
  });

  it("keeps the dome seamless by rounding the tiles across up to an even number", () => {
    expect(parseConfig("?tiles=3x2").tilesAcross).toBe(4);
  });

  it("lands the swarm on the room and hides it behind the room unless told not to", () => {
    expect(DEFAULT_CONFIG).toMatchObject({ land: true, hide: true });
    expect(parseConfig("?land=0").land).toBe(false);
    expect(parseConfig("?land=0").hide).toBe(true);
    expect(parseConfig("?hide=0").hide).toBe(false);
    expect(parseConfig("?hide=0").land).toBe(true);
    expect(parseConfig("?land=1&hide=yes")).toMatchObject({ land: true, hide: true });
  });

  it("stands a made-up room in for the headset only with fakeroom=1", () => {
    expect(DEFAULT_CONFIG.fakeRoom).toBe(false);
    expect(parseConfig("?fakeroom=1").fakeRoom).toBe(true);
    expect(parseConfig("?fakeroom=0").fakeRoom).toBe(false);
    expect(parseConfig("?fakeroom=yes").fakeRoom).toBe(false);
  });
});
