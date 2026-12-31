import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { swarmFragmentShader, swarmVertexShader } from "../src/web/scenes/swarmShader";

/**
 * With landing and hiding both off the swarm must draw exactly as it did before it knew about
 * the room: that is the baseline the headset's frame rates are compared against. These are the
 * fingerprints of the four shader texts as they were at the end of phase 4 (commit 54f38fa,
 * worked out from that commit's swarmShader.ts), so an edit to the part of the shader the
 * room's effects share with it cannot change the baseline unnoticed.
 *
 * A change to the swarm that is meant to change the picture for everyone (a formation, the
 * drift, the streaks) changes these too: work the new fingerprints out and say so in the commit.
 */
const PHASE_4_FINGERPRINTS = {
  vertex: "e190a57d3fc72c78c8f00311dffacdd1477f4233cc799df047d9c4435edac7e3",
  vertexWithStreaks: "1fcd4e1e57e9ec37bdd004d3cc6e8809f3b4b3b2adc4c65f763ea943631613ea",
  fragment: "0a70740661963031098238b4a7c0166a5edc4a369cb49258d8ca6fff41177527",
  fragmentWithStreaks: "053577597bfec0cc34560dca286e7751b5b4943595061857a8b21d78d8893a78",
};

const fingerprint = (shader: string) => createHash("sha256").update(shader).digest("hex");
const ROOM_EFFECTS_OFF = { land: false, hide: false };

describe("the swarm's shaders with landing and hiding off", () => {
  it("are phase 4's vertex shaders, character for character", () => {
    expect(fingerprint(swarmVertexShader(false, ROOM_EFFECTS_OFF))).toBe(PHASE_4_FINGERPRINTS.vertex);
    expect(fingerprint(swarmVertexShader(true, ROOM_EFFECTS_OFF))).toBe(PHASE_4_FINGERPRINTS.vertexWithStreaks);
  });

  it("are phase 4's fragment shaders, character for character", () => {
    expect(fingerprint(swarmFragmentShader(false, ROOM_EFFECTS_OFF))).toBe(PHASE_4_FINGERPRINTS.fragment);
    expect(fingerprint(swarmFragmentShader(true, ROOM_EFFECTS_OFF))).toBe(PHASE_4_FINGERPRINTS.fragmentWithStreaks);
  });

  it("differ from the shaders with either effect on, so the fingerprints are of the right thing", () => {
    expect(fingerprint(swarmVertexShader(false, { land: true }))).not.toBe(PHASE_4_FINGERPRINTS.vertex);
    expect(fingerprint(swarmVertexShader(false, { hide: true }))).not.toBe(PHASE_4_FINGERPRINTS.vertex);
    expect(fingerprint(swarmFragmentShader(false, { hide: true }))).not.toBe(PHASE_4_FINGERPRINTS.fragment);
  });
});
