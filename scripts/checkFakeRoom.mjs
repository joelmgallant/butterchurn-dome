// The fake-room part of the page check: see check-page.mjs. `fakeroom=1` stands a made-up room
// and a made-up depth picture in for the headset's on the flat page, which is the only way the
// swarm's landing and hiding can be drawn without a headset. Each view here runs the swarm's
// shader with both in it, the room's surfaces and the depth picture handed over; it must log no
// error and draw a picture. Whether the landing looks right is for whoever reads the
// screenshots: a picture that is lit but wrong passes. Hiding is measured: see checkHiding().
import { IS_BLACK, eventually, openPage, wait } from "./checkPageTools.mjs";

const SETTLE_MS = 4000;
const LIT_TIMEOUT_MS = 10_000;
// Rain and the fountain cross the fake floor and table all the time; the galaxy is wide enough
// to meet the fake wall ahead.
const FAKE_ROOM_FORMATIONS = ["rain", "fountain", "galaxy"];
// The table is a metre ahead and below eye level, out of a level view: the check drags the
// view down to it. Kept in step with RADIANS_PER_PIXEL in src/web/look.ts: about 35 degrees.
const LOOK_DOWN_PIXELS = 150;
// The fake room is a floor, four walls, a ceiling and a table: fakeRoomSurfaces().
const SENSED_IN_FAKE_ROOM = "7 surfaces, depth live";

/**
 * The fake-room views: the room showing (without it nothing lands or hides), the scene and
 * formation held still, and each formation with both kinds of MilkDrop texture, as the main
 * check opens every scene.
 */
export const FAKE_ROOM_VIEWS = ["", "&copy=1"].flatMap((mode) =>
  FAKE_ROOM_FORMATIONS.map((formation) => `res=1024&scene=${formation}&fakeroom=1&room=1&auto=0&shift=0${mode}`),
);

/** Drags the flat page's view down, as a viewer looking at the table would. Dragging up looks down. */
async function lookDown(page) {
  await page.mouse.move(640, 500);
  await page.mouse.down();
  await page.mouse.move(640, 500 - LOOK_DOWN_PIXELS, { steps: 10 });
  await page.mouse.up();
}

async function checkFakeRoomView(browser, base, query) {
  const { page, problems } = await openPage(browser, `${base}?${query}`, SETTLE_MS);
  const asked = new URLSearchParams(query);
  const view = `${asked.get("scene")}${asked.get("copy") === "1" ? "-copy" : ""}`;
  const screenshot = `artifacts/fake-room-${view}.png`;
  // As in the main check: a dark preset lights too few of a point scene's pixels to count, so
  // one more is asked for before the picture is called black.
  const isLit = () => eventually(async () => !(await page.evaluate(IS_BLACK)), LIT_TIMEOUT_MS);
  let lit = await isLit();
  if (!lit) {
    await page.keyboard.press("n");
    lit = await isLit();
  }
  if (!lit) problems.push("the picture is black");
  // What the page says it was handed: the fake room's seven surfaces and its depth picture.
  const sensed = await page.$eval("#status", ({ dataset }) => `${dataset.surfaces} surfaces, depth ${dataset.depth}`);
  if (sensed !== SENSED_IN_FAKE_ROOM) problems.push(`expected ${SENSED_IN_FAKE_ROOM}, the page reports ${sensed}`);
  await page.screenshot({ path: screenshot });
  await lookDown(page);
  await wait(500);
  const lookingDown = `artifacts/fake-room-${view}-looking-down.png`;
  await page.screenshot({ path: lookingDown });
  await page.close();
  return { query, screenshot, lookingDown, problems };
}

export async function checkFakeRoom(browser, base) {
  const results = [];
  for (const query of FAKE_ROOM_VIEWS) results.push(await checkFakeRoomView(browser, base, query));
  return results;
}

// The fake depth picture is a pillar across this part of the view, under a metre away. Kept in
// step with FAKE_PILLAR in src/web/room/fakeRoom.ts, which a plain script cannot import.
const PILLAR = { left: 0.6, right: 0.8 };
// The rain falls all round the viewer, out to two metres: most of what is in the pillar's part
// of the view is behind the pillar. Landing is off, so that hiding is the only thing the room
// showing can change.
const HIDING_VIEW = "res=1024&scene=rain&fakeroom=1&room=1&land=0&auto=0&shift=0";
const HIDING_SAMPLES = 8;
const HIDING_ROUNDS = 3;
// Longer than the room's half-second fade, so each count is taken with the toggle fully over.
const ROOM_FADE_MS = 900;
// Fewer lit pixels than this, over a round of samples, is a preset too dark to compare on.
const FEWEST_LIT_TO_COMPARE = 8000;
// Hiding must take at least this share off what the room showing leaves lit on the other page.
const HIDING_MARGIN = 0.8;

/** How many pixels are lit in the pillar's part of the picture, read right after a frame is drawn. */
const LIT_IN_PILLAR = `new Promise((resolve) => requestAnimationFrame(() => {
  const gl = document.querySelector("#view").getContext("webgl2");
  const left = Math.floor(gl.drawingBufferWidth * ${PILLAR.left});
  const width = Math.floor(gl.drawingBufferWidth * ${PILLAR.right}) - left;
  const height = gl.drawingBufferHeight;
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(left, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let lit = 0;
  for (let at = 0; at < pixels.length; at += 4) if (pixels[at] + pixels[at + 1] + pixels[at + 2] > 24) lit += 1;
  resolve(lit);
}))`;

/**
 * What is wrong with the counts, if anything. Each page gives two: the pixels lit in the
 * pillar's part of the picture with the room showing, and with it not. Hiding applies only
 * while the room shows, so on the hiding page the room showing must leave fewer lit; on the
 * page opened with hide=0 it must change nothing, which is what the first is measured against.
 */
export function hidingProblems(hiding, plain) {
  const darkest = Math.min(hiding.roomHidden, plain.roomHidden);
  if (darkest < FEWEST_LIT_TO_COMPARE) return [`too little is lit in the pillar's part of the picture to compare: ${darkest} pixels`];
  const leftByHiding = hiding.roomShowing / hiding.roomHidden;
  const leftWithout = plain.roomShowing / plain.roomHidden;
  if (leftByHiding < leftWithout * HIDING_MARGIN) return [];
  const percent = (share) => `${Math.round(share * 100)}%`;
  return [`hiding should leave fewer pixels lit behind the pillar: the room showing leaves ${percent(leftByHiding)} lit with it, ${percent(leftWithout)} with hide=0`];
}

/**
 * Counts the lit pixels in the pillar's part of the picture with the room showing and with it
 * not, turn and turn about on one page. Two pages cannot be compared with each other: each
 * runs its own MilkDrop, and one can be many times brighter than the other at any moment.
 */
async function litWithAndWithoutRoom(browser, address) {
  const { page, problems } = await openPage(browser, address, SETTLE_MS);
  const lit = { roomShowing: 0, roomHidden: 0 };
  const toggleRoom = async () => {
    await page.keyboard.press("r");
    await wait(ROOM_FADE_MS);
  };
  for (let round = 0; round < HIDING_ROUNDS && lit.roomHidden < FEWEST_LIT_TO_COMPARE; round++) {
    // A dark preset lights too little to compare on: another is asked for.
    if (round > 0) {
      await page.keyboard.press("n");
      await wait(SETTLE_MS);
    }
    lit.roomShowing = 0;
    lit.roomHidden = 0;
    for (let sample = 0; sample < HIDING_SAMPLES; sample++) {
      lit.roomShowing += await page.evaluate(LIT_IN_PILLAR);
      await toggleRoom();
      lit.roomHidden += await page.evaluate(LIT_IN_PILLAR);
      await toggleRoom();
    }
  }
  return { page, problems, lit };
}

/** Points behind the fake pillar must not be drawn while the room shows, and must be with hide=0. */
export async function checkHiding(browser, base) {
  const hiding = await litWithAndWithoutRoom(browser, `${base}?${HIDING_VIEW}`);
  await hiding.page.screenshot({ path: "artifacts/fake-room-hiding-on.png" });
  await hiding.page.close();
  const plain = await litWithAndWithoutRoom(browser, `${base}?${HIDING_VIEW}&hide=0`);
  await plain.page.screenshot({ path: "artifacts/fake-room-hiding-off.png" });
  await plain.page.close();
  const problems = [...hiding.problems, ...plain.problems, ...hidingProblems(hiding.lit, plain.lit)];
  return { query: `hiding: ${HIDING_VIEW}, then with hide=0`, litWithHiding: hiding.lit, litWithout: plain.lit, problems };
}
