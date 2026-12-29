import { describe, expect, it } from "vitest";
import {
  AUDIO_FRAME_BYTES,
  PROTOCOL_VERSION,
  SAMPLE_COUNT,
  decodeAudioFrame,
  encodeAudioFrame,
  parseMessage,
  roleFromUrl,
  silentFrame,
  socketPath,
} from "../src/protocol/protocol";

function filled(value: number): Uint8Array {
  return new Uint8Array(SAMPLE_COUNT).fill(value);
}

describe("audio frames", () => {
  it("round-trips the three channels", () => {
    const bytes = encodeAudioFrame({ mono: filled(1), left: filled(2), right: filled(3) });
    expect(bytes.length).toBe(AUDIO_FRAME_BYTES);
    const frame = decodeAudioFrame(bytes);
    expect(frame?.mono).toEqual(filled(1));
    expect(frame?.left).toEqual(filled(2));
    expect(frame?.right).toEqual(filled(3));
  });

  it("rejects a frame of the wrong size or tag", () => {
    expect(decodeAudioFrame(new Uint8Array(10))).toBeNull();
    const bytes = encodeAudioFrame(silentFrame());
    bytes[0] = 9;
    expect(decodeAudioFrame(bytes)).toBeNull();
  });

  it("reuses the output buffer when one is given", () => {
    const out = new Uint8Array(AUDIO_FRAME_BYTES);
    expect(encodeAudioFrame(silentFrame(), out)).toBe(out);
  });

  it("makes silence at the midpoint", () => {
    expect(silentFrame().mono.every((sample) => sample === 128)).toBe(true);
  });
});

describe("protocol version", () => {
  it("stays at 1: the track message is additive", () => {
    expect(PROTOCOL_VERSION).toBe(1);
  });
});

describe("parseMessage", () => {
  it("accepts a preset", () => {
    const text = JSON.stringify({ type: "preset", name: "a", blend: 2, preset: { baseVals: {} } });
    expect(parseMessage(text)).toEqual({ type: "preset", name: "a", blend: 2, preset: { baseVals: {} } });
  });

  it("accepts known intents only", () => {
    expect(parseMessage('{"type":"intent","intent":"random"}')).toEqual({ type: "intent", intent: "random" });
    expect(parseMessage('{"type":"intent","intent":"lock"}')).toBeNull();
  });

  it("accepts source status", () => {
    expect(parseMessage('{"type":"source","connected":true}')).toEqual({ type: "source", connected: true });
  });

  it("accepts a track and keeps nothing a sender adds to it", () => {
    expect(parseMessage('{"type":"track"}')).toEqual({ type: "track" });
    expect(parseMessage('{"type":"track","title":"a song","preset":{}}')).toEqual({ type: "track" });
  });

  it("rejects malformed input", () => {
    expect(parseMessage("not json")).toBeNull();
    expect(parseMessage("[]")).toBeNull();
    expect(parseMessage('{"type":"preset","name":"a"}')).toBeNull();
    expect(parseMessage('{"type":"preset","name":"a","blend":-1,"preset":{}}')).toBeNull();
    expect(parseMessage('{"type":"preset","name":"a","blend":1,"preset":null}')).toBeNull();
  });
});

describe("socket paths", () => {
  it("round-trips each role", () => {
    expect(roleFromUrl(socketPath("source"))).toBe("source");
    expect(roleFromUrl(socketPath("viewer"))).toBe("viewer");
  });

  it("rejects unknown paths and other protocol versions", () => {
    expect(roleFromUrl("/ws/admin?v=1")).toBeNull();
    expect(roleFromUrl("/ws/viewer?v=99")).toBeNull();
    expect(roleFromUrl("/ws/viewer")).toBeNull();
  });
});
