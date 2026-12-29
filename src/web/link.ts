import {
  decodeAudioFrame,
  parseMessage,
  socketPath,
  type AudioFrame,
  type Intent,
  type IntentMessage,
  type PresetMessage,
} from "../protocol/protocol";

const RETRY_MS = 2_000;

export interface LinkHandlers {
  onAudio(frame: AudioFrame): void;
  onPreset(message: PresetMessage): void;
  /** A new song started in Cider. */
  onTrack(): void;
  /** Whether the Cider plugin is connected to the relay. */
  onSource(connected: boolean): void;
  /** Whether this page is connected to the relay. */
  onRelay(connected: boolean): void;
}

/** Keeps a viewer socket open to the relay that served the page, reconnecting when it drops. */
export function connectLink(handlers: LinkHandlers) {
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  const url = `${scheme}://${location.host}${socketPath("viewer")}`;
  let socket: WebSocket | null = null;

  function open() {
    const opened = new WebSocket(url);
    opened.binaryType = "arraybuffer";
    socket = opened;
    opened.onopen = () => handlers.onRelay(true);
    opened.onmessage = (event) => {
      if (typeof event.data === "string") {
        const message = parseMessage(event.data);
        if (message?.type === "preset") handlers.onPreset(message);
        else if (message?.type === "source") handlers.onSource(message.connected);
        else if (message?.type === "track") handlers.onTrack();
        return;
      }
      const frame = decodeAudioFrame(new Uint8Array(event.data as ArrayBuffer));
      if (frame) handlers.onAudio(frame);
    };
    opened.onclose = () => {
      handlers.onRelay(false);
      handlers.onSource(false);
      window.setTimeout(open, RETRY_MS);
    };
  }
  open();

  return {
    sendIntent(intent: Intent) {
      if (socket?.readyState !== WebSocket.OPEN) return;
      const message: IntentMessage = { type: "intent", intent };
      socket.send(JSON.stringify(message));
    },
  };
}

export type Link = ReturnType<typeof connectLink>;
