import type { Intent } from "../protocol/protocol";

/** What an input asks for: a request for Cider's cycler, or something the headset decides itself. */
export type Action = Intent | "toggleHud" | "nextScene" | "toggleRoom";

/** Pressed state of each controller's buttons, indexed as in the xr-standard gamepad mapping. */
export interface PadSnapshot {
  left: readonly boolean[];
  right: readonly boolean[];
}

export const EMPTY_PADS: PadSnapshot = Object.freeze({ left: [], right: [] });

const TRIGGER = 0;
const LOWER_FACE_BUTTON = 4; // A on the right controller, X on the left
const UPPER_FACE_BUTTON = 5; // B on the right controller, Y on the left

type Hand = keyof PadSnapshot;

const BINDINGS: readonly { hand: Hand; button: number; action: Action }[] = [
  { hand: "right", button: LOWER_FACE_BUTTON, action: "random" },
  { hand: "right", button: TRIGGER, action: "random" },
  { hand: "right", button: UPPER_FACE_BUTTON, action: "prev" },
  { hand: "left", button: LOWER_FACE_BUTTON, action: "toggleHud" },
  { hand: "left", button: UPPER_FACE_BUTTON, action: "nextScene" },
  { hand: "left", button: TRIGGER, action: "toggleRoom" },
];

/** Actions for buttons that went down between two snapshots, each action at most once. */
export function actionsFor(previous: PadSnapshot, current: PadSnapshot): Action[] {
  const pressedNow = BINDINGS.filter(
    ({ hand, button }) => current[hand][button] === true && previous[hand][button] !== true,
  );
  return [...new Set(pressedNow.map((binding) => binding.action))];
}

function pressedButtons(gamepad: Gamepad | undefined): boolean[] {
  return gamepad ? gamepad.buttons.map((button) => button.pressed) : [];
}

export function snapshotPads(inputSources: Iterable<XRInputSource>): PadSnapshot {
  const sources = [...inputSources];
  const buttonsOf = (hand: Hand) => pressedButtons(sources.find((source) => source.handedness === hand)?.gamepad);
  return { left: buttonsOf("left"), right: buttonsOf("right") };
}

const KEYS: Readonly<Record<string, Action>> = {
  n: "random",
  arrowright: "random",
  p: "prev",
  arrowleft: "prev",
  h: "toggleHud",
  s: "nextScene",
  r: "toggleRoom",
};

/** Flat-page keyboard mapping. */
export function keyAction(key: string): Action | null {
  return KEYS[key.toLowerCase()] ?? null;
}

/** The part of a keyboard event the mapping needs. */
export interface KeyPress {
  key: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/**
 * The action for a key going down on the flat page. A key with Ctrl, Cmd or Alt is a browser
 * shortcut (Cmd+S), not ours. A held key repeats, and each repeated next-scene would move the
 * target on again, running through scenes in the dark until the key is let go, so it counts once.
 * So does the room toggle, which would otherwise flicker in and out for as long as the key is held.
 */
export function keyPressAction(press: KeyPress): Action | null {
  if (press.ctrlKey || press.metaKey || press.altKey) return null;
  const action = keyAction(press.key);
  const oncePerPress = action === "nextScene" || action === "toggleRoom";
  return oncePerPress && press.repeat ? null : action;
}
