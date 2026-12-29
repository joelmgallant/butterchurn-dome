import { RESTING_BEAT, detectBeat, type BeatState } from "../beat";
import { advanceRainHold } from "./formations/rain";
import { TIME_WRAP_SECONDS } from "./formations/shared";
import { smoothedBass } from "./particlePulse";
import { smoothLevel } from "./smoothing";
import { AVERAGE_AUDIO, RIPPLE_SECONDS, driftSpeed, type SwarmAudio } from "./swarmMotion";
import type { AudioLevels } from "./types";

/**
 * What the swarm carries from one frame to the next besides its shift: the smoothed audio, the
 * beat detector, the ripples travelling, the drift's clock, and how far the rain is held back.
 * One pure step per frame, so the swarm scene only copies the result into uniforms.
 */
export interface SwarmFrame {
  audio: SwarmAudio;
  beatState: BeatState;
  /** Whether a beat landed on this frame. */
  beat: boolean;
  /** The ages in seconds of the two newest ripples; RIPPLE_SECONDS once a ripple has ended. */
  rippleAges: readonly [number, number];
  /** The clock the drift's currents turn by: it runs faster with the mids. */
  driftClock: number;
  /** How far the rain's clock is held back, in seconds: see rain.ts. */
  rainHeld: number;
}

/** No ripple travelling. */
export const SPENT_RIPPLES: readonly [number, number] = Object.freeze([RIPPLE_SECONDS, RIPPLE_SECONDS]);

export const RESTING_SWARM_FRAME: Readonly<SwarmFrame> = Object.freeze({
  audio: AVERAGE_AUDIO,
  beatState: RESTING_BEAT,
  beat: false,
  rippleAges: SPENT_RIPPLES,
  driftClock: 0,
  rainHeld: 0,
});

/** Mids only set the pace of the drift, and a pace that twitched would show. */
const MID_SMOOTHING_SECONDS = 0.5;
/** Treble makes points flash: on quickly, off a little slower, so a flash is seen. */
const TREBLE_ATTACK_SECONDS = 0.03;
const TREBLE_RELEASE_SECONDS = 0.2;

/**
 * One frame of smoothing. Bass keeps the pulse the particle scenes always had: quick up, so a
 * beat lands on the beat, and slower down.
 */
export function smoothAudio(previous: SwarmAudio, levels: AudioLevels, delta: number): SwarmAudio {
  const trebleSeconds = levels.treble > previous.treble ? TREBLE_ATTACK_SECONDS : TREBLE_RELEASE_SECONDS;
  return {
    bass: smoothedBass(previous.bass, levels.bass, delta),
    mid: smoothLevel(previous.mid, levels.mid, delta, MID_SMOOTHING_SECONDS),
    treble: smoothLevel(previous.treble, levels.treble, delta, trebleSeconds),
  };
}

/**
 * A beat starts a new ripple. The one before it keeps travelling, so the swarm does not jump
 * back as the new one leaves; the one before that is dropped, and the beat detector's minimum
 * gap means it had all but died away by then.
 */
export function advanceRipples(ages: readonly [number, number], beat: boolean, delta: number): readonly [number, number] {
  if (!(delta > 0)) return ages;
  const aged = (age: number) => Math.min(RIPPLE_SECONDS, age + delta);
  return beat ? [0, aged(ages[0])] : [aged(ages[0]), aged(ages[1])];
}

/**
 * The drift's clock: page time, run faster or slower by the mids. Adding to it each frame,
 * instead of scaling page time, is what lets the pace change without the swarm jumping.
 */
export function advanceDriftClock(driftClock: number, mid: number, delta: number): number {
  if (!(delta > 0)) return driftClock;
  return (driftClock + delta * driftSpeed(mid)) % TIME_WRAP_SECONDS;
}

export function advanceSwarmFrame(state: SwarmFrame, levels: AudioLevels, delta: number): SwarmFrame {
  const audio = smoothAudio(state.audio, levels, delta);
  // The raw bass, not the smoothed: the smoothing is what a beat detector must not look through.
  const heard = detectBeat(state.beatState, levels.bass, delta);
  return {
    audio,
    beatState: heard.state,
    beat: heard.beat,
    rippleAges: advanceRipples(state.rippleAges, heard.beat, delta),
    driftClock: advanceDriftClock(state.driftClock, audio.mid, delta),
    rainHeld: advanceRainHold(state.rainHeld, heard.state.sinceBeat, delta),
  };
}
