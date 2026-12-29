import { describe, expect, it } from "vitest";
import { ROOM_FADE_SECONDS, advanceRoomView, initialRoomView, toggleRoom } from "../src/web/roomView";

describe("initialRoomView", () => {
  it("starts in full VR with nothing of the room showing", () => {
    expect(initialRoomView(false)).toEqual({ showRoom: false, amount: 0 });
  });

  it("starts with the room fully showing when asked to, with no fade to sit through", () => {
    expect(initialRoomView(true)).toEqual({ showRoom: true, amount: 1 });
  });
});

describe("toggleRoom", () => {
  it("changes where the amount is heading and leaves the amount itself alone", () => {
    expect(toggleRoom({ showRoom: false, amount: 0 })).toEqual({ showRoom: true, amount: 0 });
    expect(toggleRoom({ showRoom: true, amount: 0.3 })).toEqual({ showRoom: false, amount: 0.3 });
  });

  it("does not change the state it was given", () => {
    const state = initialRoomView(false);
    toggleRoom(state);
    expect(state).toEqual({ showRoom: false, amount: 0 });
  });
});

describe("advanceRoomView", () => {
  it("moves towards the room at a rate that takes the whole fade time", () => {
    const halfway = advanceRoomView({ showRoom: true, amount: 0 }, ROOM_FADE_SECONDS / 2);
    expect(halfway.amount).toBeCloseTo(0.5);
    expect(advanceRoomView(halfway, ROOM_FADE_SECONDS / 2).amount).toBe(1);
  });

  it("moves back towards black at the same rate", () => {
    expect(advanceRoomView({ showRoom: false, amount: 1 }, ROOM_FADE_SECONDS / 4).amount).toBeCloseTo(0.75);
  });

  it("turns round from where it is when toggled mid-fade", () => {
    const partWay = advanceRoomView({ showRoom: true, amount: 0 }, ROOM_FADE_SECONDS * 0.4);
    const back = advanceRoomView(toggleRoom(partWay), ROOM_FADE_SECONDS * 0.1);
    expect(back.amount).toBeCloseTo(0.3);
  });

  it("never leaves 0..1, however long a frame takes", () => {
    expect(advanceRoomView({ showRoom: true, amount: 0.9 }, 30).amount).toBe(1);
    expect(advanceRoomView({ showRoom: false, amount: 0.1 }, 30).amount).toBe(0);
  });

  it("stays put once it has arrived", () => {
    const arrived = { showRoom: true, amount: 1 };
    expect(advanceRoomView(arrived, 0.1)).toEqual(arrived);
  });

  it("ignores a frame with no usable time", () => {
    const state = { showRoom: true, amount: 0.5 };
    expect(advanceRoomView(state, 0)).toEqual(state);
    expect(advanceRoomView(state, -1)).toEqual(state);
    expect(advanceRoomView(state, Number.NaN)).toEqual(state);
  });

  it("keeps the direction it was given", () => {
    expect(advanceRoomView({ showRoom: true, amount: 0 }, 0.1).showRoom).toBe(true);
  });
});
