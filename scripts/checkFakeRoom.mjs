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

/** The fake-room views: the room showing (without it nothing lands), the scene and formation held still. */
export const FAKE_ROOM_VIEWS = FAKE_ROOM_FORMATIONS.map(
  (formation) => `res=1024&scene=${formation}&fakeroom=1&room=1&auto=0&shift=0`,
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
  const formation = new URLSearchParams(query).get("scene");
  const screenshot = `artifacts/fake-room-${formation}.png`;
  // As in the main check: a dark preset lights too few of a point scene's pixels to count, so
  // one more is asked for before the picture is called black.
  const isLit = () => eventually(async () => !(await page.evaluate(IS_BLACK)), LIT_TIMEOUT_MS);
  let lit = await isLit();
  if (!lit) {
    await page.keyboard.press("n");
    lit = await isLit();
  }
  if (!lit) problems.push("the picture is black");
  await page.screenshot({ path: screenshot });
  await lookDown(page);
  await wait(500);
  const lookingDown = `artifacts/fake-room-${formation}-looking-down.png`;
  await page.screenshot({ path: lookingDown });
  await page.close();
  return { query, screenshot, lookingDown, problems };
}

export async function checkFakeRoom(browser, base) {
  const results = [];
  for (const query of FAKE_ROOM_VIEWS) results.push(await checkFakeRoomView(browser, base, query));
  return results;
}

// The fake depth picture is a pillar across this part of the view, a metre away. Kept in step
// with FAKE_PILLAR in src/web/room/fakeRoom.ts, which a plain script cannot import.
const PILLAR = { left: 0.6, right: 0.8 };
// The rain falls all round the viewer, out to two metres: most of what is in the pillar's part
// of the view is behind the pillar.
const HIDING_VIEW = "res=1024&scene=rain&fakeroom=1&room=1&auto=0&shift=0";
const HIDING_SAMPLES = 6;
const HIDING_ROUNDS = 3;
// Fewer lit pixels than this, over a round of samples, is a preset too dark to compare on.
const FEWEST_LIT_TO_COMPARE = 2000;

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

/** What is wrong with the two counts, if anything. */
export function hidingProblems(litWithHiding, litWithout) {
  if (litWithout < FEWEST_LIT_TO_COMPARE) return [`too little is lit in the pillar's part of the picture to compare: ${litWithout} pixels`];
  if (litWithHiding >= litWithout) return [`hiding should leave fewer pixels lit behind the pillar: ${litWithHiding} lit with it, ${litWithout} without`];
  return [];
}

/**
 * Points behind the fake pillar must not be drawn. Two pages are opened side by side, one with
 * hiding and one with hide=0, so both show the same preset at the same moment, and the lit
 * pixels in the pillar's part of the picture are counted on each in turn.
 */
export async function checkHiding(browser, base) {
  const hiding = await openPage(browser, `${base}?${HIDING_VIEW}`, SETTLE_MS);
  const plain = await openPage(browser, `${base}?${HIDING_VIEW}&hide=0`, SETTLE_MS);
  const litOn = async ({ page }) => {
    // A page behind another may not be drawn at all.
    await page.bringToFront();
    return page.evaluate(LIT_IN_PILLAR);
  };
  let litWithHiding = 0;
  let litWithout = 0;
  for (let round = 0; round < HIDING_ROUNDS && litWithout < FEWEST_LIT_TO_COMPARE; round++) {
    // A dark preset lights too little to compare on: another is asked for, which both pages get.
    if (round > 0) {
      await plain.page.keyboard.press("n");
      await wait(SETTLE_MS);
    }
    litWithHiding = 0;
    litWithout = 0;
    for (let sample = 0; sample < HIDING_SAMPLES; sample++) {
      litWithHiding += await litOn(hiding);
      litWithout += await litOn(plain);
    }
  }
  await hiding.page.bringToFront();
  await hiding.page.screenshot({ path: "artifacts/fake-room-hiding-on.png" });
  await plain.page.bringToFront();
  await plain.page.screenshot({ path: "artifacts/fake-room-hiding-off.png" });
  await hiding.page.close();
  await plain.page.close();
  const problems = [...hiding.problems, ...plain.problems, ...hidingProblems(litWithHiding, litWithout)];
  return { query: `hiding: ${HIDING_VIEW}, then with hide=0`, litWithHiding, litWithout, problems };
}
