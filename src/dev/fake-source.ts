/**
 * Stands in for the Butterchurn+ Cider plugin: synthesises a beat, sends presets from the
 * stock pack, announces a new song now and then, and answers intents. Asked to, it plays one
 * quiet passage and comes back in. For developing the page
 * without Cider running.
 */
import { createRequire } from "node:module";
import WebSocket from "ws";
import {
  DEFAULT_PORT,
  SAMPLE_COUNT,
  encodeAudioFrame,
  parseMessage,
  silentFrame,
  socketPath,
  type PresetMessage,
  type TrackMessage,
} from "../protocol/protocol";

const RELAY = `ws://127.0.0.1:${process.env.PORT ?? DEFAULT_PORT}${socketPath("source")}`;
const SAMPLE_RATE = 44_100;
const FRAME_MS = 1000 / 60;
const BEAT_SECONDS = 0.5;
const CYCLE_MS = 15_000;
// Short for a song, so the scene change it causes shows up without a long wait. The page check
// sets TRACK_SECONDS shorter still, to see one inside its run.
const requestedTrackSeconds = Number(process.env.TRACK_SECONDS);
const TRACK_MS = (requestedTrackSeconds > 0 ? requestedTrackSeconds : 45) * 1000;
const RETRY_MS = 2_000;
// The page check sets DROP_AT_SECONDS to hear one big moment: the sound falls to a tenth for
// the eight seconds before that time and comes back in at it.
const dropAtSeconds = Number(process.env.DROP_AT_SECONDS);
const QUIET_BEFORE_DROP_SECONDS = 8;
const QUIET_VOLUME = 0.1;

const require = createRequire(import.meta.url);
const pack = require("butterchurn-presets/lib/butterchurnPresets.min.js");
const presets: Record<string, object> = (pack.default ?? pack).getPresets();
const names = Object.keys(presets);

function toByte(sample: number): number {
  return Math.max(0, Math.min(255, Math.round(128 + 127 * sample)));
}

/** How loud the sound is at a time: full, but for the quiet passage before a drop that was asked for. */
function volumeAt(seconds: number): number {
  const inQuietPassage = seconds >= dropAtSeconds - QUIET_BEFORE_DROP_SECONDS && seconds < dropAtSeconds;
  return inQuietPassage ? QUIET_VOLUME : 1;
}

/** A kick on every beat under a steady tone, with the tone out of phase between channels. */
function synthesise(startSeconds: number) {
  const frame = silentFrame();
  for (let index = 0; index < SAMPLE_COUNT; index++) {
    const seconds = startSeconds + index / SAMPLE_RATE;
    const beatPhase = (seconds % BEAT_SECONDS) / BEAT_SECONDS;
    const volume = volumeAt(seconds);
    const kick = Math.exp(-8 * beatPhase) * Math.sin(2 * Math.PI * 55 * seconds) * 0.8 * volume;
    const tone = Math.sin(2 * Math.PI * 440 * seconds) * 0.12 * volume;
    const hiss = (Math.random() - 0.5) * 0.06 * volume;
    frame.left[index] = toByte(kick + tone + hiss);
    frame.right[index] = toByte(kick - tone + hiss);
    frame.mono[index] = toByte(kick + hiss);
  }
  return frame;
}

const history: string[] = [];

function randomName(): string {
  return names[Math.floor(Math.random() * names.length)];
}

function connect() {
  const socket = new WebSocket(RELAY);

  function sendPreset(name: string, blend: number) {
    const message: PresetMessage = { type: "preset", name, blend, preset: presets[name] };
    socket.send(JSON.stringify(message));
    console.log(`preset: ${name}`);
  }

  function advance(blend: number) {
    history.push(randomName());
    sendPreset(history[history.length - 1], blend);
  }

  function sendTrack() {
    const message: TrackMessage = { type: "track" };
    socket.send(JSON.stringify(message));
    console.log("track: a new song");
  }

  let audioTimer: NodeJS.Timeout | undefined;
  let cycleTimer: NodeJS.Timeout | undefined;
  let trackTimer: NodeJS.Timeout | undefined;

  socket.on("open", () => {
    console.log(`connected to ${RELAY}`);
    advance(0);
    const startedAt = performance.now();
    audioTimer = setInterval(() => {
      socket.send(encodeAudioFrame(synthesise((performance.now() - startedAt) / 1000)));
    }, FRAME_MS);
    cycleTimer = setInterval(() => advance(2.7), CYCLE_MS);
    // Connecting is not a song change, so the first one comes a whole interval in.
    trackTimer = setInterval(sendTrack, TRACK_MS);
  });

  socket.on("message", (data, isBinary) => {
    if (isBinary) return;
    const message = parseMessage(data.toString());
    if (message?.type !== "intent") return;
    if (message.intent === "prev" && history.length > 1) {
      history.pop();
      sendPreset(history[history.length - 1], 1);
    } else if (message.intent === "random") {
      advance(1);
    }
  });

  socket.on("error", (error) => console.warn(`socket error: ${error.message}`));
  socket.on("close", () => {
    clearInterval(audioTimer);
    clearInterval(cycleTimer);
    clearInterval(trackTimer);
    setTimeout(connect, RETRY_MS);
  });
}

connect();
