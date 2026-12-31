// The fake-room part of the page check: see check-page.mjs. `fakeroom=1` stands a made-up room
// and a made-up depth picture in for the headset's on the flat page, which is the only way the
// swarm's landing and hiding can be drawn without a headset. Each view here runs the swarm's
// shader with both in it, the room's surfaces and the depth picture handed over; it must log no
// error and draw a picture. Whether the landing looks right is for whoever reads the
// screenshots: a picture that is lit but wrong passes. Two things are measured: see MEASURED.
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


// What is measured: the pixels lit in a part of the picture, with the room showing and with it
// not, on a page with the effect and on one without. Both effects apply only while the room
// shows, so with the effect the room showing must leave clearly fewer lit, and without it must
// change nothing. Each view has the other effect off, so only one thing can take points away.
const HELD_STILL = "auto=0&shift=0";
const MEASURED = [
  {
    // The fake depth picture is a pillar across this part of the view, under a metre away:
    // kept in step with FAKE_PILLAR in src/web/room/fakeRoom.ts, which a plain script cannot
    // import. The rain falls all round the viewer, out to two metres, so most of what is in
    // the pillar's part of the view is behind the pillar.
    effect: "hiding",
    where: "behind the pillar",
    view: `res=1024&scene=rain&fakeroom=1&room=1&land=0&${HELD_STILL}`,
    off: "hide=0",
    part: { left: 0.6, right: 0.8 },
  },
  {
    // The galaxy is centred half a metre past the fake wall ahead: most of it is beyond the wall.
    effect: "landing",
    where: "beyond the wall",
    view: `res=1024&scene=galaxy&fakeroom=1&room=1&hide=0&${HELD_STILL}`,
    off: "land=0",
    part: { left: 0, right: 1 },
  },
];
const SAMPLES = 8;
const ROUNDS = 3;
// Longer than the room's half-second fade, so each count is taken with the toggle fully over.
const ROOM_FADE_MS = 900;
// Fewer lit pixels than this, over a round of samples, is a preset too dark to compare on.
const FEWEST_LIT_TO_COMPARE = 8000;
// The effect must take at least this share off what the room showing leaves lit without it.
const EFFECT_MARGIN = 0.8;

/** How many pixels are lit in a part of the picture, read right after a frame is drawn. */
const litIn = (part) => `new Promise((resolve) => requestAnimationFrame(() => {
  const gl = document.querySelector("#view").getContext("webgl2");
  const left = Math.floor(gl.drawingBufferWidth * ${part.left});
  const width = Math.floor(gl.drawingBufferWidth * ${part.right}) - left;
  const height = gl.drawingBufferHeight;
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(left, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let lit = 0;
  for (let at = 0; at < pixels.length; at += 4) if (pixels[at] + pixels[at + 1] + pixels[at + 2] > 24) lit += 1;
  resolve(lit);
}))`;

/**
 * What is wrong with the counts, if anything. Each page gives two: the pixels lit with the room
 * showing, and with it not. Each page is compared with itself, never with the other: each runs
 * its own MilkDrop, and one can be many times brighter than the other at any moment.
 */
export function roomEffectProblems({ effect, where, off }, withEffect, without) {
  const darkest = Math.min(withEffect.roomHidden, without.roomHidden);
  if (darkest < FEWEST_LIT_TO_COMPARE) return [`too little is lit to measure ${effect} on: ${darkest} pixels`];
  const leftWithEffect = withEffect.roomShowing / withEffect.roomHidden;
  const leftWithout = without.roomShowing / without.roomHidden;
  if (leftWithEffect < leftWithout * EFFECT_MARGIN) return [];
  const percent = (share) => `${Math.round(share * 100)}%`;
  return [`${effect} should leave fewer pixels lit ${where}: the room showing leaves ${percent(leftWithEffect)} lit with it, ${percent(leftWithout)} with ${off}`];
}

/** Counts the lit pixels in a part of the picture with the room showing and with it not, turn and turn about on one page. */
async function litWithAndWithoutRoom(browser, address, part, screenshot) {
  const { page, problems } = await openPage(browser, address, SETTLE_MS);
  const lit = { roomShowing: 0, roomHidden: 0 };
  const toggleRoom = async () => {
    await page.keyboard.press("r");
    await wait(ROOM_FADE_MS);
  };
  for (let round = 0; round < ROUNDS && lit.roomHidden < FEWEST_LIT_TO_COMPARE; round++) {
    // A dark preset lights too little to compare on: another is asked for.
    if (round > 0) {
      await page.keyboard.press("n");
      await wait(SETTLE_MS);
    }
    lit.roomShowing = 0;
    lit.roomHidden = 0;
    for (let sample = 0; sample < SAMPLES; sample++) {
      lit.roomShowing += await page.evaluate(litIn(part));
      await toggleRoom();
      lit.roomHidden += await page.evaluate(litIn(part));
      await toggleRoom();
    }
  }
  await page.screenshot({ path: screenshot });
  await page.close();
  return { problems, lit };
}

async function checkRoomEffect(browser, base, measured) {
  const { effect, view, off, part } = measured;
  const withEffect = await litWithAndWithoutRoom(browser, `${base}?${view}`, part, `artifacts/fake-room-${effect}-on.png`);
  const without = await litWithAndWithoutRoom(browser, `${base}?${view}&${off}`, part, `artifacts/fake-room-${effect}-off.png`);
  const problems = [...withEffect.problems, ...without.problems, ...roomEffectProblems(measured, withEffect.lit, without.lit)];
  return { query: `${effect}: ${view}, then with ${off}`, litWithEffect: withEffect.lit, litWithout: without.lit, problems };
}

/** Every fake-room view, then the two measurements. */
export async function checkFakeRoom(browser, base) {
  const results = [];
  for (const query of FAKE_ROOM_VIEWS) results.push(await checkFakeRoomView(browser, base, query));
  for (const measured of MEASURED) results.push(await checkRoomEffect(browser, base, measured));
  return results;
}
