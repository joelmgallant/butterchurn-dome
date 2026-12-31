// Desktop end-to-end check. Starts a relay and the fake source on a spare port, opens the
// page in headless Chrome once per query string, and fails if the page logs an error, the
// picture is black, a next-preset request does not come back as a new preset, the page is
// not in the scene the query asks for, streaks are not on or off as the query asks, the room
// toggle is not where the query puts it or does not answer to R, or a next-scene request does
// not reach the next scene. A step between two
// of the swarm's formations must flow: the picture stays lit and no curtain is drawn. Any other
// step must draw the curtain.
// Then it checks the scene change on a song change: with it and, under auto=0, without it.
// Last, on a second relay (the port after CHECK_PORT), it plays a quiet passage and a drop: the
// swarm must shift to another formation on it, and under shift=0 must not.
// Before that, the fake room (fakeroom=1): the swarm must draw with the room's surfaces and depth
// picture handed to it, and fewer pixels must be lit behind the fake pillar than with hide=0.
//
//   npm run build && npm run check-page                       # every scene three ways, and streaks off
//   npm run check-page -- "scene=tunnel" "scene=terrain&copy=1"
//
// Screenshots land in artifacts/ (not committed). Without a GPU, set DOME_SOFTWARE_GL=1.
import { mkdirSync } from "node:fs";
import puppeteer from "puppeteer";
import { checkBigMoment } from "./checkBigMoment.mjs";
import { checkFakeRoom, checkHiding } from "./checkFakeRoom.mjs";
import {
  IS_BLACK,
  SCENE_ORDER,
  SHIFT_MS,
  WATCH_CURTAIN,
  eventually,
  isFlow,
  openPage,
  startChild,
  wait,
} from "./checkPageTools.mjs";

const PORT = process.env.CHECK_PORT ?? "7399";
const BASE = `http://127.0.0.1:${PORT}/`;
// The default views: every scene with the shared GL context, and again in copy mode, since a
// scene must work with both kinds of MilkDrop texture.
const SCENE_VIEWS = ["res=1024", ...SCENE_ORDER.slice(1).map((scene) => `res=1024&scene=${scene}`)];
// A third pass has the room switched on from the start. The flat page has no room to show,
// but the scenes are handed the same room amount as in a headset, so this draws the dome, the
// tunnel and the terrain through their see-through path and every other scene with it set.
// Last, formations with streaks switched off: the swarm then runs a different shader, which
// must draw too. Rain is the formation whose points fall fastest, and the step on from the
// vortex to the galaxy is a shift, which the streaked shader works out differently.
const DEFAULT_QUERIES = [
  ...SCENE_VIEWS,
  ...SCENE_VIEWS.map((view) => `${view}&copy=1`),
  ...SCENE_VIEWS.map((view) => `${view}&room=1`),
  "res=1024&scene=rain&streaks=0",
  "res=1024&scene=vortex&streaks=0",
];
const QUERIES = process.argv.slice(2).length > 0 ? process.argv.slice(2) : DEFAULT_QUERIES;
const GL_FLAGS = process.env.DOME_SOFTWARE_GL
  ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  : ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
const SETTLE_MS = 4000;
// A scene change is half a second to black and half a second back; software rendering on a
// busy machine can take several times that, so the check polls up to this long, not a fixed wait.
const TRANSITION_TIMEOUT_MS = 10_000;
// A new preset shows once its shaders are compiled, which software rendering does slowly and
// inside a frame: a few seconds on an idle machine, well over ten on a busy one.
const PRESET_TIMEOUT_MS = 30_000;
// The fake source announces a song every 45 seconds by default. The check asks for a short
// interval so it can watch one arrive. It opens its views with auto=0, so that those song
// changes cannot move the scene under a view that is checking something else, and with
// shift=0, so that the swarm cannot change formation on its own under one either.
const TRACK_SECONDS = 6;

/** The scene a query starts in: an unknown or missing name means the dome. */
function startingScene(query) {
  const asked = new URLSearchParams(query).get("scene");
  return SCENE_ORDER.includes(asked) ? asked : "dome";
}

async function checkView(browser, query, index) {
  const asked = new URLSearchParams(query);
  const pinned = ["auto", "shift"].reduce((address, name) => (asked.has(name) ? address : `${address}&${name}=0`), query);
  const { page, problems, shownScene, shownRoom, shownStreaks } = await openPage(browser, `${BASE}?${pinned}`, SETTLE_MS);
  const status = () => page.$eval("#status", (element) => element.textContent);
  const scene = startingScene(query);
  const screenshot = `artifacts/check-${index}-${scene}.png`;
  // Polled, like the scene change below: software rendering can take longer than any fixed wait
  // to draw its first lit frame or to load a preset. A dark preset lights too few of a point
  // scene's pixels to count, so one more preset is asked for before the picture is called
  // black: a scene that is broken is black on every preset and still fails.
  const isLit = () => eventually(async () => !(await page.evaluate(IS_BLACK)), TRANSITION_TIMEOUT_MS);
  let lit = await isLit();
  if (!lit) {
    await page.keyboard.press("n");
    lit = await isLit();
  }
  if (!lit) problems.push("the picture is black");
  const before = await status();
  await page.screenshot({ path: screenshot });
  await page.keyboard.press("n");
  const presetChanged = await eventually(async () => (await status()) !== before, PRESET_TIMEOUT_MS);
  const after = await status();
  if (!presetChanged) problems.push("pressing N did not change the preset");
  if (!after.startsWith("Live from Cider")) problems.push(`unexpected status: ${after}`);
  const sceneAtStart = await shownScene();
  if (sceneAtStart !== scene) problems.push(`expected scene ${scene}, the page reports ${sceneAtStart}`);
  const streaks = asked.get("streaks") === "0" ? "off" : "on";
  const streaksShown = await shownStreaks();
  if (streaksShown !== streaks) problems.push(`streaks should be ${streaks}, the page reports ${streaksShown}`);
  const room = asked.get("room") === "1" ? "on" : "off";
  const roomAtStart = await shownRoom();
  if (roomAtStart !== room) problems.push(`expected the room ${room}, the page reports ${roomAtStart}`);
  // The key is held for a few repeats: a held toggle must flip once, not flicker back.
  await page.keyboard.down("r");
  for (let repeat = 0; repeat < 3; repeat++) await page.keyboard.down("r");
  await page.keyboard.up("r");
  const toggled = room === "on" ? "off" : "on";
  // Longer than the room's fade, so the picture is judged with the toggle fully over.
  await wait(SETTLE_MS / 4);
  const roomAfter = await shownRoom();
  if (roomAfter !== toggled) problems.push(`holding R should turn the room ${toggled}, the page reports ${roomAfter}`);
  const litAfterToggle = await eventually(async () => !(await page.evaluate(IS_BLACK)), TRANSITION_TIMEOUT_MS);
  if (!litAfterToggle) problems.push("the picture is black after the room toggle");
  const following = SCENE_ORDER[(SCENE_ORDER.indexOf(scene) + 1) % SCENE_ORDER.length];
  await page.evaluate(WATCH_CURTAIN);
  await page.keyboard.press("s");
  const arrived = await eventually(async () => (await shownScene()) === following, TRANSITION_TIMEOUT_MS);
  const sceneAfter = await shownScene();
  if (!arrived) problems.push(`pressing S should reach ${following}, the page reports ${sceneAfter}`);
  if (isFlow(scene, following)) {
    // Looked at all the way through the shift: the swarm must be in view for the whole of it.
    const shiftEnds = Date.now() + SHIFT_MS;
    let wentBlack = false;
    while (Date.now() < shiftEnds) wentBlack = (await page.evaluate(IS_BLACK)) || wentBlack;
    if (wentBlack) problems.push(`the picture went black during the shift to ${following}`);
    if (await page.evaluate("window.curtainWasDrawn")) problems.push(`the shift to ${following} drew the curtain`);
  } else if (!(await page.evaluate("window.curtainWasDrawn"))) {
    problems.push(`the change to ${following} did not fade through black`);
  }
  const litAgain = await eventually(async () => !(await page.evaluate(IS_BLACK)), TRANSITION_TIMEOUT_MS);
  if (!litAgain) problems.push("the picture is black after the scene change");
  await page.screenshot({ path: `artifacts/check-${index}-${scene}-then-${following}.png` });
  await page.close();
  return { query, scene, sceneAfter, room, roomAfter, streaks: streaksShown, screenshot, status: after, problems };
}

/** A song change moves an ordinary page on from its first scene and leaves an auto=0 page alone. */
async function checkSongChange(browser) {
  const songWaitMs = TRACK_SECONDS * 1000 + TRANSITION_TIMEOUT_MS;
  const following = await openPage(browser, `${BASE}?res=512`, SETTLE_MS);
  const moved = await eventually(async () => (await following.shownScene()) !== "dome", songWaitMs);
  if (!moved) following.problems.push("a song change did not move the page to the next scene");
  await following.page.close();
  const pinned = await openPage(browser, `${BASE}?res=512&auto=0`, SETTLE_MS);
  // Long enough for at least one song change to arrive and for a scene change to have finished.
  await wait(songWaitMs);
  const sceneAfter = await pinned.shownScene();
  if (sceneAfter !== "dome") pinned.problems.push(`with auto=0 a song change moved the page to ${sceneAfter}`);
  await pinned.page.close();
  return { query: "song change: res=512, then res=512&auto=0", problems: [...following.problems, ...pinned.problems] };
}

mkdirSync("artifacts", { recursive: true });
const childEnv = { PORT, TRACK_SECONDS: String(TRACK_SECONDS) };
const relay = startChild("src/relay/main.ts", childEnv);
await wait(1500);
const source = startChild("src/dev/fake-source.ts", childEnv);
await wait(1500);
if (relay.hasExited() || source.hasExited()) {
  relay.stop();
  source.stop();
  console.error(`The relay or the fake source did not stay up. Is port ${PORT} in use? Set CHECK_PORT to another.`);
  process.exit(1);
}
const browser = await puppeteer.launch({ headless: true, args: [...GL_FLAGS, "--window-size=1280,800"] });
const results = [];
try {
  for (const [index, query] of QUERIES.entries()) results.push(await checkView(browser, query, index));
  results.push(...(await checkFakeRoom(browser, BASE)), await checkHiding(browser, BASE));
  results.push(await checkSongChange(browser));
  results.push(await checkBigMoment(browser, String(Number(PORT) + 1)));
} finally {
  await browser.close();
  source.stop();
  relay.stop();
}
console.log(JSON.stringify(results, null, 1));
const failed = results.filter((result) => result.problems.length > 0);
process.exit(failed.length > 0 ? 1 : 0);
