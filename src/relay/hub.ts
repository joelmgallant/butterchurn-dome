import {
  decodeAudioFrame,
  parseMessage,
  type PresetMessage,
  type Role,
  type SourceStatusMessage,
  type TrackMessage,
} from "../protocol/protocol";

/** The part of a WebSocket the hub needs. */
export interface Client {
  send(data: string | Uint8Array): void;
  close(): void;
  readonly bufferedAmount: number;
}

/** A viewer further behind than this misses audio frames instead of queueing them. */
export const MAX_BUFFERED_BYTES = 256 * 1024;

/**
 * Routes messages between one source (the Cider plugin) and any number of viewers.
 * Holds no sockets of its own, so it runs under test with plain objects.
 */
export function createHub() {
  let source: Client | null = null;
  const viewers = new Set<Client>();
  let lastPreset: PresetMessage | null = null;

  function statusText(): string {
    const status: SourceStatusMessage = { type: "source", connected: source !== null };
    return JSON.stringify(status);
  }

  function toViewers(data: string) {
    viewers.forEach((viewer) => viewer.send(data));
  }

  function joinSource(client: Client): () => void {
    const replaced = source;
    source = client;
    replaced?.close();
    toViewers(statusText());
    return () => {
      if (source !== client) return;
      source = null;
      toViewers(statusText());
    };
  }

  function joinViewer(client: Client): () => void {
    viewers.add(client);
    client.send(statusText());
    if (lastPreset) client.send(JSON.stringify({ ...lastPreset, blend: 0 }));
    return () => void viewers.delete(client);
  }

  return {
    /** Registers a client and returns the function that removes it. */
    join(role: Role, client: Client): () => void {
      return role === "source" ? joinSource(client) : joinViewer(client);
    },

    text(role: Role, client: Client, text: string) {
      const message = parseMessage(text);
      if (!message) return;
      if (role === "source" && client === source && message.type === "preset") {
        lastPreset = message;
        toViewers(text);
      } else if (role === "source" && client === source && message.type === "track") {
        // A song change is a moment, not a state, so it is never kept for viewers that join
        // later. The parsed message goes out, not the text that came in: it has no fields, so
        // nothing the source added rides along unvalidated.
        const track: TrackMessage = message;
        toViewers(JSON.stringify(track));
      } else if (role === "viewer" && viewers.has(client) && message.type === "intent") {
        source?.send(text);
      }
    },

    binary(role: Role, client: Client, data: Uint8Array) {
      if (role !== "source" || client !== source || !decodeAudioFrame(data)) return;
      viewers.forEach((viewer) => {
        if (viewer.bufferedAmount <= MAX_BUFFERED_BYTES) viewer.send(data);
      });
    },

    counts() {
      return { source: source !== null, viewers: viewers.size };
    },
  };
}

export type Hub = ReturnType<typeof createHub>;
