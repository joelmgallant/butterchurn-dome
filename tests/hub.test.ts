import { describe, expect, it } from "vitest";
import { encodeAudioFrame, silentFrame } from "../src/protocol/protocol";
import { MAX_BUFFERED_BYTES, createHub, type Client } from "../src/relay/hub";

interface FakeClient extends Client {
  sent: (string | Uint8Array)[];
  closed: boolean;
}

function fakeClient(bufferedAmount = 0): FakeClient {
  const client: FakeClient = {
    sent: [],
    closed: false,
    bufferedAmount,
    send: (data) => void client.sent.push(data),
    close: () => void (client.closed = true),
  };
  return client;
}

const PRESET = JSON.stringify({ type: "preset", name: "one", blend: 2.7, preset: { baseVals: {} } });
const TRACK = '{"type":"track"}';
const AUDIO = encodeAudioFrame(silentFrame());

function sentJson(client: FakeClient): unknown[] {
  return client.sent.filter((data): data is string => typeof data === "string").map((text) => JSON.parse(text));
}

describe("hub", () => {
  it("tells a new viewer whether a source is connected", () => {
    const hub = createHub();
    const viewer = fakeClient();
    hub.join("viewer", viewer);
    expect(sentJson(viewer)).toEqual([{ type: "source", connected: false }]);
  });

  it("announces the source arriving and leaving", () => {
    const hub = createHub();
    const viewer = fakeClient();
    hub.join("viewer", viewer);
    const leave = hub.join("source", fakeClient());
    leave();
    expect(sentJson(viewer).slice(1)).toEqual([
      { type: "source", connected: true },
      { type: "source", connected: false },
    ]);
  });

  it("forwards audio from the source to every viewer", () => {
    const hub = createHub();
    const source = fakeClient();
    const first = fakeClient();
    const second = fakeClient();
    hub.join("source", source);
    hub.join("viewer", first);
    hub.join("viewer", second);
    hub.binary("source", source, AUDIO);
    expect(first.sent.at(-1)).toBe(AUDIO);
    expect(second.sent.at(-1)).toBe(AUDIO);
  });

  it("drops audio for a viewer that is backed up", () => {
    const hub = createHub();
    const source = fakeClient();
    const slow = fakeClient(MAX_BUFFERED_BYTES + 1);
    hub.join("source", source);
    hub.join("viewer", slow);
    hub.binary("source", source, AUDIO);
    expect(slow.sent.some((data) => typeof data !== "string")).toBe(false);
  });

  it("ignores audio that is not a valid frame or not from the source", () => {
    const hub = createHub();
    const source = fakeClient();
    const viewer = fakeClient();
    hub.join("source", source);
    hub.join("viewer", viewer);
    hub.binary("source", source, new Uint8Array(5));
    hub.binary("viewer", viewer, AUDIO);
    expect(viewer.sent.some((data) => typeof data !== "string")).toBe(false);
    expect(source.sent).toEqual([]);
  });

  it("forwards presets and replays the last one, unblended, to a late viewer", () => {
    const hub = createHub();
    const source = fakeClient();
    const early = fakeClient();
    hub.join("source", source);
    hub.join("viewer", early);
    hub.text("source", source, PRESET);
    expect(sentJson(early).at(-1)).toMatchObject({ type: "preset", name: "one", blend: 2.7 });

    const late = fakeClient();
    hub.join("viewer", late);
    expect(sentJson(late)).toEqual([
      { type: "source", connected: true },
      { type: "preset", name: "one", blend: 0, preset: { baseVals: {} } },
    ]);
  });

  it("forwards viewer intents to the source only", () => {
    const hub = createHub();
    const source = fakeClient();
    const viewer = fakeClient();
    const other = fakeClient();
    hub.join("source", source);
    hub.join("viewer", viewer);
    hub.join("viewer", other);
    hub.text("viewer", viewer, '{"type":"intent","intent":"prev"}');
    expect(sentJson(source)).toEqual([{ type: "intent", intent: "prev" }]);
    expect(sentJson(other)).toEqual([{ type: "source", connected: true }]);
  });

  it("does not let a viewer send presets or a source send intents", () => {
    const hub = createHub();
    const source = fakeClient();
    const viewer = fakeClient();
    hub.join("source", source);
    hub.join("viewer", viewer);
    hub.text("viewer", viewer, PRESET);
    hub.text("source", source, '{"type":"intent","intent":"prev"}');
    hub.text("source", source, "garbage");
    expect(source.sent).toEqual([]);
    expect(sentJson(viewer)).toEqual([{ type: "source", connected: true }]);
  });

  it("forwards a track from the source to every viewer, stripped to its canonical form", () => {
    const hub = createHub();
    const source = fakeClient();
    const first = fakeClient();
    const second = fakeClient();
    hub.join("source", source);
    hub.join("viewer", first);
    hub.join("viewer", second);
    hub.text("source", source, '{"type":"track","title":"a song"}');
    expect(first.sent.at(-1)).toBe('{"type":"track"}');
    expect(second.sent.at(-1)).toBe('{"type":"track"}');
    expect(source.sent).toEqual([]);
  });

  it("does not replay a track to a late viewer", () => {
    const hub = createHub();
    const source = fakeClient();
    hub.join("source", source);
    hub.text("source", source, PRESET);
    hub.text("source", source, TRACK);

    const late = fakeClient();
    hub.join("viewer", late);
    expect(sentJson(late)).toEqual([
      { type: "source", connected: true },
      { type: "preset", name: "one", blend: 0, preset: { baseVals: {} } },
    ]);
  });

  it("drops a track from a viewer or from a source that has been replaced", () => {
    const hub = createHub();
    const old = fakeClient();
    hub.join("source", old);
    const current = fakeClient();
    hub.join("source", current);
    const viewer = fakeClient();
    hub.join("viewer", viewer);
    hub.text("viewer", viewer, TRACK);
    hub.text("source", old, TRACK);
    expect(sentJson(viewer)).toEqual([{ type: "source", connected: true }]);
    expect(current.sent).toEqual([]);
  });

  it("replaces the old source when a new one joins", () => {
    const hub = createHub();
    const old = fakeClient();
    const leaveOld = hub.join("source", old);
    const next = fakeClient();
    hub.join("source", next);
    expect(old.closed).toBe(true);

    const viewer = fakeClient();
    hub.join("viewer", viewer);
    leaveOld();
    expect(sentJson(viewer)).toEqual([{ type: "source", connected: true }]);
    hub.binary("source", old, AUDIO);
    expect(viewer.sent.length).toBe(1);
  });

  it("stops sending to a viewer that left", () => {
    const hub = createHub();
    const source = fakeClient();
    const viewer = fakeClient();
    hub.join("source", source);
    const leave = hub.join("viewer", viewer);
    leave();
    hub.binary("source", source, AUDIO);
    expect(viewer.sent.length).toBe(1);
    expect(hub.counts()).toEqual({ source: true, viewers: 0 });
  });
});
