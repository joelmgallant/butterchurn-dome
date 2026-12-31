import type { SceneName } from "./scenes/types";

const FPS_REFRESH_MS = 500;

/**
 * The status line on the flat page. Its data attributes are read over remote debugging and
 * by the page check, where the in-headset panel cannot be seen.
 */
export function createStatus(element: HTMLElement) {
  let relayConnected = false;
  let sourceConnected = false;
  let presetName = "Waiting for a preset";
  let sceneName: SceneName | null = null;
  let framesSinceRefresh = 0;
  let lastRefresh = performance.now();
  let framesPerSecond = 0;

  function linkStatus(): string {
    if (!relayConnected) return "Relay not reachable";
    if (!sourceConnected) return "Waiting for Cider";
    return "Live from Cider";
  }

  function show() {
    element.textContent = `${linkStatus()} · ${presetName}`;
  }

  function showScene() {
    if (sceneName) element.dataset.scene = sceneName;
  }

  show();

  return {
    linkStatus,
    presetName: () => presetName,
    framesPerSecond: () => framesPerSecond,
    setRelay(connected: boolean) {
      relayConnected = connected;
      show();
    },
    setSource(connected: boolean) {
      sourceConnected = connected;
      show();
    },
    setPreset(name: string) {
      presetName = name;
      show();
    },
    /** Written straight away, so a reader never waits for the next frame-rate refresh. */
    setScene(name: SceneName) {
      sceneName = name;
      showScene();
    },
    /** Which way the room toggle points. Nothing in the headset says so, so the page's readers ask here. */
    setRoom(showRoom: boolean) {
      element.dataset.room = showRoom ? "on" : "off";
    },
    /** Whether the swarm draws its fast points as streaks, for the frame-rate log and the page check. */
    setStreaks(drawn: boolean) {
      element.dataset.streaks = drawn ? "on" : "off";
    },
    /**
     * What the swarm is doing with the real room, for the frame-rate log: whether landing and
     * hiding are switched on, how many surfaces there are to land on, and whether there is a
     * depth picture to hide behind. On with no surfaces, or with no depth, is an effect doing
     * nothing. Written only on a change: this is called every frame.
     */
    setRoomSense(sense: { land: boolean; hide: boolean; surfaces: number; depthLive: boolean }) {
      const shown = {
        land: sense.land ? "on" : "off",
        hide: sense.hide ? "on" : "off",
        surfaces: String(sense.surfaces),
        depth: sense.depthLive ? "live" : "none",
      };
      for (const [name, value] of Object.entries(shown)) {
        if (element.dataset[name] !== value) element.dataset[name] = value;
      }
    },
    /**
     * Whether the black a scene change fades through is being drawn. The page check reads it to
     * tell a fade from a flow between two of the swarm's formations, which draws no curtain.
     */
    setCurtain(drawn: boolean) {
      const curtain = drawn ? "drawn" : "open";
      // Written only on a change, so anything watching the element is not woken every frame.
      if (element.dataset.curtain !== curtain) element.dataset.curtain = curtain;
    },
    /** Call once per frame. */
    countFrame(now: number, presenting: boolean) {
      framesSinceRefresh += 1;
      const elapsed = now - lastRefresh;
      if (elapsed < FPS_REFRESH_MS) return;
      framesPerSecond = Math.round((framesSinceRefresh * 1000) / elapsed);
      framesSinceRefresh = 0;
      lastRefresh = now;
      element.dataset.fps = String(framesPerSecond);
      element.dataset.presenting = String(presenting);
      showScene();
    },
  };
}
