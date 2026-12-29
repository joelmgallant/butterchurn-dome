import type { SwarmAudio } from "../swarmMotion";
import { FORMATION_NAMES, type FormationName } from "../types";
import { FOUNTAIN_GLSL, fountainCentre, fountainPointDiameter, fountainPosition } from "./fountain";
import { GALAXY_GLSL, galaxyCentre, galaxyPointDiameter, galaxyPosition } from "./galaxy";
import { ORB_GLSL, orbCentre, orbPointDiameter, orbPosition } from "./orb";
import { PARTICLES_GLSL, particlesCentre, particlesPointDiameter, particlesPosition } from "./particles";
import { RAIN_GLSL, rainCentre, rainPointDiameter, rainPosition } from "./rain";
import { RIBBONS_GLSL, ribbonsCentre, ribbonsPointDiameter, ribbonsPosition } from "./ribbons";
import { RING_GLSL, ringCentre, ringPointDiameter, ringPosition } from "./ring";
import type { PointSeeds } from "./seeds";
import type { FormationExtras, FormationPoint } from "./shared";
import { VORTEX_GLSL, vortexCentre, vortexPointDiameter, vortexPosition } from "./vortex";

/** Everything the swarm needs to know about one formation. */
export interface Formation {
  /** The reference function: where a point is, in swarm space, and how much of it shows. */
  position(seeds: PointSeeds, clock: number, audio: SwarmAudio, extras?: FormationExtras): FormationPoint;
  /** The shader's twin of `position`: declares `vec4 <name>Formation(PointSeeds seeds, float clock)`. */
  glsl: string;
  /** How wide a point is drawn, in metres. One count serves every formation, so this is each one's own lever. */
  pointDiameter(audio: SwarmAudio): number;
  /** The middle of the formation in swarm space: where its ripples start. */
  centre(headHeight: number): [number, number, number];
}

/** One entry per formation. The type makes a formation name without an entry a compile error. */
export const FORMATIONS: Record<FormationName, Formation> = {
  particles: {
    position: particlesPosition,
    glsl: PARTICLES_GLSL,
    pointDiameter: particlesPointDiameter,
    centre: particlesCentre,
  },
  orb: { position: orbPosition, glsl: ORB_GLSL, pointDiameter: orbPointDiameter, centre: orbCentre },
  fountain: {
    position: fountainPosition,
    glsl: FOUNTAIN_GLSL,
    pointDiameter: fountainPointDiameter,
    centre: fountainCentre,
  },
  vortex: { position: vortexPosition, glsl: VORTEX_GLSL, pointDiameter: vortexPointDiameter, centre: vortexCentre },
  galaxy: { position: galaxyPosition, glsl: GALAXY_GLSL, pointDiameter: galaxyPointDiameter, centre: galaxyCentre },
  ribbons: {
    position: ribbonsPosition,
    glsl: RIBBONS_GLSL,
    pointDiameter: ribbonsPointDiameter,
    centre: ribbonsCentre,
  },
  rain: { position: rainPosition, glsl: RAIN_GLSL, pointDiameter: rainPointDiameter, centre: rainCentre },
  ring: { position: ringPosition, glsl: RING_GLSL, pointDiameter: ringPointDiameter, centre: ringCentre },
};

/** The number the shader knows a formation by. */
export function formationIndex(name: FormationName): number {
  return FORMATION_NAMES.indexOf(name);
}
