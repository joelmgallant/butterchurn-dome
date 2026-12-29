/** How long the room takes to come in or go out: the same half second as each half of a scene change. */
export const ROOM_FADE_SECONDS = 0.5;

export interface RoomViewState {
  /** Where the view is heading: the real room, or full VR. */
  showRoom: boolean;
  /** How much of the room shows now: 0 is black behind the scene, 1 is the room. */
  amount: number;
}

/** The amount starts at its target, so a page opened with `room=1` has no fade to sit through. */
export function initialRoomView(showRoom: boolean): RoomViewState {
  return { showRoom, amount: showRoom ? 1 : 0 };
}

/** Turns round from wherever the amount is, so a change of mind mid-fade never makes the picture jump. */
export function toggleRoom(state: RoomViewState): RoomViewState {
  return { ...state, showRoom: !state.showRoom };
}

/** Moves the amount towards its target. A long frame ends the fade and no more: it never leaves 0..1. */
export function advanceRoomView(state: RoomViewState, deltaSeconds: number): RoomViewState {
  const target = state.showRoom ? 1 : 0;
  if (state.amount === target || !(deltaSeconds > 0)) return state;
  const step = deltaSeconds / ROOM_FADE_SECONDS;
  const amount = state.showRoom ? Math.min(1, state.amount + step) : Math.max(0, state.amount - step);
  return { ...state, amount };
}
