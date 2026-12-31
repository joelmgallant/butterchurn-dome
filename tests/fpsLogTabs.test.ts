import { describe, expect, it } from "vitest";
import {
  ANSWER_MAX_AGE_MS,
  domeTabs,
  formationOf,
  freshStatus,
  rowFor,
  sampleKey,
  watchedIndex,
  type StatusSample,
} from "../scripts/fpsLogTabs.mjs";

const sample = (overrides: Partial<StatusSample> = {}): StatusSample => ({
  text: "Live from Cider · Geiss · Spiral Artifact",
  fps: 72,
  presenting: true,
  scene: "rain",
  room: "off",
  streaks: "on",
  land: "on",
  hide: "on",
  surfaces: 5,
  depth: "live",
  ...overrides,
});

describe("domeTabs", () => {
  it("keeps the pages whose address contains the fragment, and nothing else", () => {
    const tabs = [
      { type: "page", url: "http://localhost:7333/?scene=orb" },
      { type: "service_worker", url: "http://localhost:7333/worker.js" },
      { type: "page", url: "https://example.com/" },
      { type: "page", url: "http://localhost:7333/?res=2048" },
      { type: "page" },
    ];
    expect(domeTabs(tabs, "localhost:7333")).toEqual([tabs[0], tabs[3]]);
    expect(domeTabs(tabs, "res=2048")).toEqual([tabs[3]]);
    expect(domeTabs(tabs, "nowhere")).toEqual([]);
  });
});

describe("watchedIndex", () => {
  it("watches the tab that is presenting, wherever it comes among the dome tabs", () => {
    expect(watchedIndex([{ presenting: false }, { presenting: false }, { presenting: true }])).toBe(2);
    expect(watchedIndex([{ presenting: true }, { presenting: false }])).toBe(0);
  });

  it("falls back to the first when none is presenting", () => {
    expect(watchedIndex([{ presenting: false }, { presenting: false }])).toBe(0);
  });

  it("passes over a tab that did not answer", () => {
    expect(watchedIndex([undefined, { presenting: true }])).toBe(1);
    expect(watchedIndex([undefined, undefined])).toBe(0);
  });
});

describe("freshStatus", () => {
  const status = sample();

  it("is a tab's last answer while that answer is recent", () => {
    expect(freshStatus({ status, at: 10_000 }, 10_400)).toBe(status);
    expect(freshStatus({ status, at: 10_000 }, 10_000 + ANSWER_MAX_AGE_MS)).toBe(status);
  });

  it("is nothing for a tab that has stopped answering, so a tab gone to sleep is not logged as it last was", () => {
    expect(freshStatus({ status, at: 10_000 }, 10_001 + ANSWER_MAX_AGE_MS)).toBeUndefined();
  });

  it("is nothing for a tab that has never answered", () => {
    expect(freshStatus(undefined, 10_000)).toBeUndefined();
  });

  it("keeps an answer for a little over one second's poll and no longer", () => {
    expect(ANSWER_MAX_AGE_MS).toBeGreaterThan(1000);
    expect(ANSWER_MAX_AGE_MS).toBeLessThan(3000);
  });
});

describe("formationOf", () => {
  it("names the formation for the swarm's scenes and marks the others as not the swarm", () => {
    expect(formationOf("rain")).toBe("rain");
    expect(formationOf("particles")).toBe("particles");
    expect(formationOf("dome")).toBe("-");
    expect(formationOf("toString")).toBe("-");
  });
});

describe("sampleKey and rowFor", () => {
  it("files samples by scene, formation, streaks, room and preset", () => {
    const key = sampleKey(sample());
    expect(sampleKey(sample({ fps: 30 }))).toBe(key);
    expect(sampleKey(sample({ streaks: "off" }))).not.toBe(key);
    expect(sampleKey(sample({ room: "on" }))).not.toBe(key);
    expect(sampleKey(sample({ scene: "ring" }))).not.toBe(key);
    expect(sampleKey(sample({ text: "Live from Cider · Another preset" }))).not.toBe(key);
  });

  it("files samples by what the swarm is doing with the room: landing, hiding, the surface count and live depth", () => {
    const key = sampleKey(sample());
    expect(sampleKey(sample({ land: "off" }))).not.toBe(key);
    expect(sampleKey(sample({ hide: "off" }))).not.toBe(key);
    expect(sampleKey(sample({ surfaces: 0 }))).not.toBe(key);
    expect(sampleKey(sample({ depth: "none" }))).not.toBe(key);
  });

  it("writes the room columns into the row, the surface count as a number", () => {
    expect(rowFor(sampleKey(sample({ land: "on", hide: "off", surfaces: 7, depth: "none" })), [72])).toMatchObject({
      land: "on",
      hide: "off",
      surfaces: 7,
      depth: "none",
      preset: "Geiss · Spiral Artifact",
    });
  });

  it("writes the formation and the streaks setting into the row", () => {
    expect(rowFor(sampleKey(sample()), [72, 72, 72])).toEqual({
      scene: "rain",
      formation: "rain",
      streaks: "on",
      room: "off",
      land: "on",
      hide: "on",
      surfaces: 5,
      depth: "live",
      preset: "Geiss · Spiral Artifact",
      seconds: 3,
      min: 72,
      avg: 72,
      max: 72,
    });
    expect(rowFor(sampleKey(sample({ scene: "tunnel", streaks: "off" })), [90])).toMatchObject({
      scene: "tunnel",
      formation: "-",
      streaks: "off",
    });
  });

  it("leaves a preset's first two seconds out of its figures once it has more than three", () => {
    const row = rowFor(sampleKey(sample()), [20, 30, 70, 72, 74]);
    expect(row).toMatchObject({ seconds: 5, min: 70, avg: 72, max: 74 });
    expect(rowFor(sampleKey(sample()), [20, 30, 70])).toMatchObject({ seconds: 3, min: 20, max: 70 });
  });
});
