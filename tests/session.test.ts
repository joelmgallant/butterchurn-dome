import { describe, expect, it } from "vitest";
import { backdropRoomAmount, readyToPlaceAgain, sessionModeFor, sessionOptionsFor } from "../src/web/session";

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

describe("readyToPlaceAgain", () => {
  it("has nothing to do while no placement is waiting", () => {
    expect(readyToPlaceAgain({ waiting: false, presenting: true, headTracked: true })).toBe(false);
    expect(readyToPlaceAgain({ waiting: false, presenting: false, headTracked: false })).toBe(false);
  });

  it("waits in the headset until a frame arrives with the head tracked", () => {
    expect(readyToPlaceAgain({ waiting: true, presenting: true, headTracked: false })).toBe(false);
    expect(readyToPlaceAgain({ waiting: true, presenting: true, headTracked: true })).toBe(true);
  });

  it("places straight away on the flat page, where the camera is the only pose there is", () => {
    expect(readyToPlaceAgain({ waiting: true, presenting: false, headTracked: false })).toBe(true);
  });
});

describe("sessionOptionsFor", () => {
  const PHASE_4_OPTIONS = { requiredFeatures: ["local-floor"], optionalFeatures: ["layers"] };

  it("asks for exactly phase 4's session with landing and hiding both off", () => {
    expect(sessionOptionsFor({ land: false, hide: false })).toEqual(PHASE_4_OPTIONS);
  });

  it("asks for the room's flat surfaces, as an optional feature, when landing is on", () => {
    expect(sessionOptionsFor({ land: true, hide: false })).toEqual({
      requiredFeatures: ["local-floor"],
      optionalFeatures: ["layers", "plane-detection"],
    });
  });

  it("asks for the room's depth, in the form three.js reads, when hiding is on", () => {
    expect(sessionOptionsFor({ land: false, hide: true })).toEqual({
      requiredFeatures: ["local-floor"],
      optionalFeatures: ["layers", "depth-sensing"],
      depthSensing: { usagePreference: ["gpu-optimized"], dataFormatPreference: [] },
    });
  });

  it("asks for both with both on", () => {
    expect(sessionOptionsFor({ land: true, hide: true })).toEqual({
      requiredFeatures: ["local-floor"],
      optionalFeatures: ["layers", "plane-detection", "depth-sensing"],
      depthSensing: { usagePreference: ["gpu-optimized"], dataFormatPreference: [] },
    });
  });

  it("says nothing about depth at all with hiding off", () => {
    expect(sessionOptionsFor({ land: true, hide: false })).not.toHaveProperty("depthSensing");
  });

  it("never makes a room feature a required one: a headset without it still gets a session", () => {
    for (const land of [false, true]) {
      for (const hide of [false, true]) {
        expect(sessionOptionsFor({ land, hide }).requiredFeatures).toEqual(["local-floor"]);
      }
    }
  });
});
