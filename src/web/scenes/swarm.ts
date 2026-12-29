import * as THREE from "three";
import { createFloorAnchor } from "./anchor";
import { FORMATIONS, formationIndex } from "./formations/index";
import { createSwarmSeeds } from "./formations/seeds";
import { bassPulse, wrappedClock } from "./formations/shared";
import { createAdditivePoints } from "./pointSprite";
import { AVERAGE_AUDIO, smoothAudio, type SwarmAudio } from "./swarmMotion";
import { SWARM_FRAGMENT_SHADER, swarmVertexShader } from "./swarmShader";
import { advanceShift, isShifting, requestShift, settledAt, shiftEase, type ShiftState } from "./swarmShift";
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
  { tilesAcross, tilesDown }: SceneSettings,
): SwarmScene {
  const seeds = createSwarmSeeds({ count: SWARM_POINT_COUNT, tilesAcross, tilesDown, seed: SEED });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(seeds.places, 3));
  geometry.setAttribute("motionSeeds", new THREE.BufferAttribute(seeds.motions, 3));
  geometry.setAttribute("frameCoordinate", new THREE.BufferAttribute(seeds.frameCoordinates, 2));

  let shift = settledAt(FORMATION_NAMES[0]);
  let audio: SwarmAudio = AVERAGE_AUDIO;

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
    pointDiameter: { value: pointDiameter(shift, audio) },
    viewportHeight: { value: 1 },
  };
  const { points, material } = createAdditivePoints(geometry, uniforms, {
    vertexShader: swarmVertexShader(),
    fragmentShader: SWARM_FRAGMENT_SHADER,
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
    /** The swarm stays where it was put when it came in; only the uniforms change. */
    update(frame) {
      anchor(frame);
      audio = smoothAudio(audio, frame.levels, frame.delta);
      shift = advanceShift(shift, frame.delta);
      uniforms.newestRow.value = waveform.offset.y;
      uniforms.bassPulse.value = bassPulse(audio);
      uniforms.clock.value = wrappedClock(frame.seconds);
      uniforms.fromFormation.value = formationIndex(shift.from);
      uniforms.toFormation.value = formationIndex(shift.to);
      uniforms.shiftProgress.value = isShifting(shift) ? shift.progress : 1;
      uniforms.pointDiameter.value = pointDiameter(shift, audio);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
