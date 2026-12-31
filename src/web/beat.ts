import { smoothLevel } from "./scenes/smoothing";

/** How far above its running average the bass must be to count as a beat. */
export const BEAT_MARGIN = 1.3;
/**
 * The levels are relative to the song's own long-run average, which is 1. A beat is louder
 * than that: without this floor, noise in a near-silent passage would count, since any rise
 * from next to nothing is many times the running average.
 */
export const BEAT_FLOOR = 1;
/** Beats closer together than this are one beat: about 150 to the minute at the fastest. */
export const BEAT_MIN_GAP_SECONDS = 0.4;
/** How far back the running average looks: long enough to sit between the beats, not on them. */
export const BEAT_AVERAGE_SECONDS = 1.5;

export interface BeatState {
  /** The bass level's running average. */
  average: number;
  /** Seconds since the last beat. */
  sinceBeat: number;
}

/** No beat yet, and none recent enough to matter. */
export const RESTING_BEAT: Readonly<BeatState> = Object.freeze({ average: 1, sinceBeat: 60 });

/**
 * One frame of beat detection on the bass level: a beat is a jump above the running average
 * by a margin, no sooner than the minimum gap after the last. Pure, and written in elapsed
 * time, so it hears the same beats at 90 frames a second as at 10.
 */
export function detectBeat(state: BeatState, bass: number, deltaSeconds: number): { state: BeatState; beat: boolean } {
  if (!(deltaSeconds > 0) || !Number.isFinite(bass)) return { state, beat: false };
  const sinceBeat = state.sinceBeat + deltaSeconds;
  const beat = bass > BEAT_FLOOR && bass > state.average * BEAT_MARGIN && sinceBeat >= BEAT_MIN_GAP_SECONDS;
  const average = smoothLevel(state.average, bass, deltaSeconds, BEAT_AVERAGE_SECONDS);
  return { state: { average, sinceBeat: beat ? 0 : sinceBeat }, beat };
}
