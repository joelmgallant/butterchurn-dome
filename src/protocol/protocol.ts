/**
 * Wire format between the Cider plugin (source), the relay and the headset page (viewer).
 * The Butterchurn+ plugin carries a copy of this file; bump PROTOCOL_VERSION in both when
 * the format changes in a way an older peer would misread. A new message type does not count:
 * the relay drops what it cannot parse, so `track` was added without a bump.
 */
export const PROTOCOL_VERSION = 1;
export const DEFAULT_PORT = 7333;

/** Butterchurn's analyser window: samples per channel in one audio frame. */
export const SAMPLE_COUNT = 1024;
export const AUDIO_TAG = 1;
export const AUDIO_FRAME_BYTES = 1 + SAMPLE_COUNT * 3;
/** Unsigned 8-bit time-domain samples rest at the midpoint. */
export const SILENCE = 128;

/** Time-domain samples (0 to 255) as Butterchurn's render({ audioLevels }) takes them. */
export interface AudioFrame {
  mono: Uint8Array;
  left: Uint8Array;
  right: Uint8Array;
}

export function silentFrame(): AudioFrame {
  const channel = () => new Uint8Array(SAMPLE_COUNT).fill(SILENCE);
  return { mono: channel(), left: channel(), right: channel() };
}

export function encodeAudioFrame(frame: AudioFrame, out = new Uint8Array(AUDIO_FRAME_BYTES)): Uint8Array {
  out[0] = AUDIO_TAG;
  out.set(frame.mono, 1);
  out.set(frame.left, 1 + SAMPLE_COUNT);
  out.set(frame.right, 1 + SAMPLE_COUNT * 2);
  return out;
}

/** Returns views into `bytes`, or null when it is not an audio frame. */
export function decodeAudioFrame(bytes: Uint8Array): AudioFrame | null {
  if (bytes.length !== AUDIO_FRAME_BYTES || bytes[0] !== AUDIO_TAG) return null;
  return {
    mono: bytes.subarray(1, 1 + SAMPLE_COUNT),
    left: bytes.subarray(1 + SAMPLE_COUNT, 1 + SAMPLE_COUNT * 2),
    right: bytes.subarray(1 + SAMPLE_COUNT * 2),
  };
}

export const INTENTS = ["random", "prev"] as const;
export type Intent = (typeof INTENTS)[number];

/** Source to viewers: the plugin loaded this preset. Carries the whole preset object. */
export interface PresetMessage {
  type: "preset";
  name: string;
  /** Seconds to crossfade from the previous preset. */
  blend: number;
  preset: object;
}

/** Viewer to source: a request for the plugin's cycler. */
export interface IntentMessage {
  type: "intent";
  intent: Intent;
}

/** Relay to viewers: whether the plugin is connected. */
export interface SourceStatusMessage {
  type: "source";
  connected: boolean;
}

/**
 * Source to viewers: a new song started. It says nothing about the song: the headset only
 * needs the moment, and a message with no fields has nothing to validate.
 */
export interface TrackMessage {
  type: "track";
}

export type Message = PresetMessage | IntentMessage | SourceStatusMessage | TrackMessage;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readPreset(raw: Record<string, unknown>): PresetMessage | null {
  const { name, blend, preset } = raw;
  if (typeof name !== "string" || typeof blend !== "number" || !Number.isFinite(blend) || blend < 0) return null;
  if (!isRecord(preset)) return null;
  return { type: "preset", name, blend, preset };
}

/** Validates one JSON text message; null for anything unrecognised. */
export function parseMessage(text: string): Message | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case "preset":
      return readPreset(raw);
    case "intent":
      return INTENTS.includes(raw.intent as Intent) ? { type: "intent", intent: raw.intent as Intent } : null;
    case "source":
      return typeof raw.connected === "boolean" ? { type: "source", connected: raw.connected } : null;
    case "track":
      // Built afresh, so anything else a sender put in the message is left behind.
      return { type: "track" };
    default:
      return null;
  }
}

export type Role = "source" | "viewer";

export function socketPath(role: Role): string {
  return `/ws/${role}?v=${PROTOCOL_VERSION}`;
}

/** The role a socket URL asks for; null for unknown paths or another protocol version. */
export function roleFromUrl(url: string): Role | null {
  const parsed = new URL(url, "http://relay");
  if (parsed.searchParams.get("v") !== String(PROTOCOL_VERSION)) return null;
  if (parsed.pathname === "/ws/source") return "source";
  if (parsed.pathname === "/ws/viewer") return "viewer";
  return null;
}
