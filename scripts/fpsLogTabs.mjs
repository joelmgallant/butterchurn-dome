// The parts of fps-log.mjs that need no headset, so they can be tested: which tab to watch,
// and how a sample is filed.
import { FORMATIONS } from "./sceneNames.mjs";

/** The headset browser's tabs that are the dome page: pages whose address contains the fragment. */
export function domeTabs(tabs, fragment) {
  return tabs.filter((tab) => tab.type === "page" && typeof tab.url === "string" && tab.url.includes(fragment));
}

/**
 * Which of the dome tabs to take this second's sample from, given each one's status (or
 * nothing, for a tab that did not answer): the one that is presenting in the headset. Stale
 * dome tabs pile up in the Quest browser, and the first one found is often not the one being
 * worn. With none presenting it falls back to the first, which the caller then counts as
 * waiting for VR.
 */
export function watchedIndex(statuses) {
  const presenting = statuses.findIndex((status) => status?.presenting === true);
  return presenting === -1 ? 0 : presenting;
}

/** How old a tab's last answer may be and still stand for the tab now: a little over one poll. */
export const ANSWER_MAX_AGE_MS = 1500;

/**
 * A tab's status for this second, given its last answer and when it came: nothing once the
 * answer is stale. Tabs are asked and never waited for, because a tab the browser has put to
 * sleep does not answer, and waiting on it would stretch every second of the log.
 */
export function freshStatus(answer, nowMs) {
  return answer && nowMs - answer.at <= ANSWER_MAX_AGE_MS ? answer.status : undefined;
}

/** The swarm's formation a scene name stands for, or "-" for a scene that is not the swarm. */
export function formationOf(scene) {
  return FORMATIONS.includes(scene) ? scene : "-";
}

/**
 * What a sample is grouped by. Tabs separate the parts: no status value contains one. The room
 * columns are what the swarm is doing with the real room: landing and hiding as switched, how
 * many surfaces there are to land on, and whether there is a depth picture to hide behind.
 */
export function sampleKey(sample) {
  const preset = sample.text.split(" · ").slice(1).join(" · ");
  const { scene, streaks, room, land, hide, surfaces, depth } = sample;
  return [scene, formationOf(scene), streaks, room, land, hide, surfaces, depth, preset].join("\t");
}

/** One row of the log from a key and the frame rates filed under it. */
export function rowFor(key, samples) {
  const [scene, formation, streaks, room, land, hide, surfaces, depth, preset] = key.split("\t");
  // The first two samples of a preset cover its crossfade and shader compile.
  const settled = samples.length > 3 ? samples.slice(2) : samples;
  const average = settled.reduce((sum, fps) => sum + fps, 0) / settled.length;
  return {
    scene,
    formation,
    streaks,
    room,
    land,
    hide,
    surfaces: Number(surfaces),
    depth,
    preset,
    seconds: samples.length,
    min: Math.min(...settled),
    avg: Math.round(average),
    max: Math.max(...settled),
  };
}
