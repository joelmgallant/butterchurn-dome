import * as THREE from "three";
import { createFloorAnchor } from "./anchor";
import { FORMATIONS, formationIndex } from "./formations/index";
import { createSwarmSeeds } from "./formations/seeds";
import { bassPulse, wrappedClock } from "./formations/shared";
import { createAdditivePoints } from "./pointSprite";
import { createRoomUniforms, createRoomUpdate } from "./swarmRoom";
import { RESTING_SWARM_FRAME, advanceSwarmFrame } from "./swarmFrame";
import { twinkleStrength } from "./swarmLook";
import type { SwarmAudio } from "./swarmMotion";
import { swarmFragmentShader, swarmVertexShader } from "./swarmShader";
import { advanceShift, isShifting, requestShift, settledAt, shiftEase, type ShiftState } from "./swarmShift";
import { earlierHeldSeconds, earlierShiftProgress, streaksDrawn } from "./swarmStreaks";
import { FORMATION_NAMES, type DomeScene, type FormationName, type SceneInputs, type SceneSettings } from "./types";

/**
 * How many points the swarm has, whatever formation it is in. A first guess: the cloud ran
 * 40,000 and the orb 15,000. The first thing to change if the headset cannot hold frame rate.
 */
export const SWARM_POINT_COUNT = 30_000;
const SEED = 30_000;

/** The particle scenes as one scene. `name` is the formation showing or being shifted to. */
export interface SwarmScene extends DomeScene {
  readonly name: FormationName;
  /**
   * Flows to the formation over a couple of seconds. While the swarm is not being drawn there
   * is nothing to flow, so it takes the formation at once.
   */
  shiftTo(formation: FormationName): void;
  /** Whether the points are on their way between two formations. */
  isShifting(): boolean;
}

/** Where the ripples start during a shift: on the way from one formation's centre to the other's. */
function rippleCentre(shift: ShiftState, headHeight: number, target: THREE.Vector3): THREE.Vector3 {
  const leaving = FORMATIONS[shift.from].centre(headHeight);
  const arriving = FORMATIONS[shift.to].centre(headHeight);
  const share = shiftEase(shift.progress);
  return target.fromArray(leaving.map((from, axis) => from + (arriving[axis] - from) * share));
}

/** How wide a point is drawn during a shift: between the two formations' own widths. */
function pointDiameter(shift: ShiftState, audio: SwarmAudio): number {
  const leaving = FORMATIONS[shift.from].pointDiameter(audio);
  const arriving = FORMATIONS[shift.to].pointDiameter(audio);
  return leaving + (arriving - leaving) * shiftEase(shift.progress);
}

/**
 * One cloud of points that takes any of the formations and flows between them. Each point is
 * coloured from its own spot in the MilkDrop frame, which it keeps through every shift.
 */
export function createSwarmScene(
  { texture, waveform }: SceneInputs,
  { tilesAcross, tilesDown, streaks: streaksAsked, land, hide }: SceneSettings,
): SwarmScene {
  const streaks = streaksDrawn(streaksAsked);
  const seeds = createSwarmSeeds({ count: SWARM_POINT_COUNT, tilesAcross, tilesDown, seed: SEED });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(seeds.places, 3));
  geometry.setAttribute("motionSeeds", new THREE.BufferAttribute(seeds.motions, 3));
  geometry.setAttribute("lookSeeds", new THREE.BufferAttribute(seeds.looks, 2));
  geometry.setAttribute("frameCoordinate", new THREE.BufferAttribute(seeds.frameCoordinates, 2));

  let shift = settledAt(FORMATION_NAMES[0]);
  let motion = RESTING_SWARM_FRAME;

  const uniforms = {
    map: { value: texture },
    waveform: { value: waveform },
    newestRow: { value: waveform.offset.y },
    headHeight: { value: 0 },
    bassPulse: { value: 1 },
    clock: { value: 0 },
    fromFormation: { value: 0 },
    toFormation: { value: 0 },
    shiftProgress: { value: 1 },
    earlierShiftProgress: { value: 1 },
    twinkleStrength: { value: 0 },
    driftClock: { value: 0 },
    rainHeld: { value: 0 },
    earlierRainHeld: { value: 0 },
    rippleCentre: { value: new THREE.Vector3() },
    rippleAges: { value: new THREE.Vector2(...motion.rippleAges) },
    pointDiameter: { value: pointDiameter(shift, motion.audio) },
    viewportHeight: { value: 1 },
    ...createRoomUniforms(),
  };
  const updateRoom = createRoomUpdate(uniforms, { land, hide });
  const { points, material } = createAdditivePoints(geometry, uniforms, {
    vertexShader: swarmVertexShader(streaks, { land, hide }),
    fragmentShader: swarmFragmentShader(streaks, { hide }),
  });

  // Swarm space is fixed here, when the swarm comes in, and not on a shift: nothing jumps.
  const anchor = createFloorAnchor(points, (headHeight) => {
    uniforms.headHeight.value = headHeight;
  });

  return {
    get name() {
      return shift.to;
    },
    object: points,
    shiftTo(formation) {
      shift = points.parent ? requestShift(shift, formation) : settledAt(formation);
    },
    isShifting: () => isShifting(shift),
    /** The swarm stays where it was put when it came in; only the uniforms change. */
    update(frame) {
      anchor(frame);
      const rainHeldLastFrame = motion.rainHeld;
      motion = advanceSwarmFrame(motion, frame.levels, frame.delta);
      shift = advanceShift(shift, frame.delta);
      uniforms.newestRow.value = waveform.offset.y;
      uniforms.bassPulse.value = bassPulse(motion.audio);
      uniforms.twinkleStrength.value = twinkleStrength(motion.audio.treble);
      uniforms.driftClock.value = motion.driftClock;
      uniforms.rainHeld.value = motion.rainHeld;
      uniforms.earlierRainHeld.value = earlierHeldSeconds(motion.rainHeld, rainHeldLastFrame, frame.delta);
      rippleCentre(shift, uniforms.headHeight.value, uniforms.rippleCentre.value);
      uniforms.rippleAges.value.set(...motion.rippleAges);
      uniforms.clock.value = wrappedClock(frame.seconds);
      uniforms.fromFormation.value = formationIndex(shift.from);
      uniforms.toFormation.value = formationIndex(shift.to);
      uniforms.shiftProgress.value = isShifting(shift) ? shift.progress : 1;
      uniforms.earlierShiftProgress.value = earlierShiftProgress(shift.progress, isShifting(shift));
      uniforms.pointDiameter.value = pointDiameter(shift, motion.audio);
      updateRoom(frame);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
