import { describe, expect, it } from "vitest";
import { backdropRoomAmount, sessionModeFor } from "../src/web/session";

describe("sessionModeFor", () => {
  it("asks for mixed reality when the browser offers it", () => {
    expect(sessionModeFor(true, true)).toBe("immersive-ar");
    expect(sessionModeFor(true, false)).toBe("immersive-ar");
  });

  it("falls back to full VR when mixed reality is not offered", () => {
    expect(sessionModeFor(false, true)).toBe("immersive-vr");
  });

  it("has nothing to ask for when neither is offered", () => {
    expect(sessionModeFor(false, false)).toBeNull();
  });
});

describe("backdropRoomAmount", () => {
  it("lets the room through as far as the toggle says in a session that blends over the room", () => {
    expect(backdropRoomAmount("alpha-blend", 0)).toBe(0);
    expect(backdropRoomAmount("alpha-blend", 0.4)).toBe(0.4);
    expect(backdropRoomAmount("additive", 1)).toBe(1);
  });

  it("stays black in a full VR session, which has no room to show", () => {
    expect(backdropRoomAmount("opaque", 0)).toBe(0);
    expect(backdropRoomAmount("opaque", 1)).toBe(0);
  });

  it("needs no backdrop on the flat page, whatever the toggle says", () => {
    expect(backdropRoomAmount(undefined, 0)).toBe(1);
    expect(backdropRoomAmount(undefined, 1)).toBe(1);
  });
});
