import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, parseConfig } from "../src/web/config";

describe("parseConfig", () => {
  it("uses the defaults for an empty query", () => {
    expect(parseConfig("")).toEqual(DEFAULT_CONFIG);
  });

  it("reads every parameter", () => {
    expect(parseConfig("?res=1536&tiles=2x1&copy=1&hud=1")).toEqual({
      resolution: 1536,
      tilesAcross: 2,
      tilesDown: 1,
      copyMode: true,
      showHud: true,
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

  it("keeps the dome seamless by rounding the tiles across up to an even number", () => {
    expect(parseConfig("?tiles=3x2").tilesAcross).toBe(4);
  });
});
