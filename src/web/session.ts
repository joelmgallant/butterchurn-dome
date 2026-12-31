import type * as THREE from "three";
import type { Config } from "./config";

export type SessionMode = "immersive-ar" | "immersive-vr";

/**
 * Full VR and mixed reality are separate kinds of session and a page cannot move between them
 * without ending the one it is in. So the page asks for mixed reality wherever it is offered,
 * and shows full VR inside it with a black backdrop; plain VR is the fallback.
 */
export function sessionModeFor(arSupported: boolean, vrSupported: boolean): SessionMode | null {
  if (arSupported) return "immersive-ar";
  return vrSupported ? "immersive-vr" : null;
}

/**
 * What the backdrop is told, given how the session puts the picture in front of the viewer
 * (`undefined` on the flat page) and how far the room toggle has gone. A full VR session has
 * no room to show, so its backdrop stays black. The flat page's canvas is opaque and cleared
 * to black already, so there is nothing for a backdrop to hide and it is not drawn.
 */
export function backdropRoomAmount(blendMode: XREnvironmentBlendMode | undefined, roomAmount: number): number {
  if (blendMode === undefined) return 1;
  return blendMode === "opaque" ? 0 : roomAmount;
}

/**
 * Whether the scene can now be placed again after the viewer went into or came out of the
 * headset. A session's first frames can arrive before the headset has a pose for the head,
 * and until one does the camera sits at the floor's origin: a scene placed from there would
 * be centred on the floor. So in the headset the placement waits for a tracked frame.
 */
export function readyToPlaceAgain(state: { waiting: boolean; presenting: boolean; headTracked: boolean }): boolean {
  return state.waiting && (!state.presenting || state.headTracked);
}

/**
 * What the session is asked for. The floor is height 0 in every scene, so the session cannot do
 * without it. `layers` is what three.js's own button asked for in phases 1 and 2; keeping it
 * keeps the same drawing path. The room's features are optional: refused or missing, that
 * effect is simply off. With landing and hiding both off this is phase 4's session, feature
 * for feature, so there is always a clean baseline to compare against.
 */
export function sessionOptionsFor({ land, hide }: Pick<Config, "land" | "hide">): XRSessionInit {
  // The room's flat surfaces, from the room setup done on the headset: what the swarm lands on.
  const planes = land ? ["plane-detection"] : [];
  const depth = hide ? ["depth-sensing"] : [];
  const options: XRSessionInit = { requiredFeatures: ["local-floor"], optionalFeatures: ["layers", ...planes, ...depth] };
  // The depth picture as a texture on the graphics processor is the only form three.js reads
  // (WebXRManager.js), so it is the only one asked for; any number format the headset has will do.
  return hide ? { ...options, depthSensing: { usagePreference: ["gpu-optimized"], dataFormatPreference: [] } } : options;
}

/** Chrome on the Quest can also start a session from its own address-bar button, where it has one. */
type OfferingXRSystem = XRSystem & { offerSession?: XRSystem["requestSession"] };

async function isSupported(xr: XRSystem, mode: SessionMode): Promise<boolean> {
  // A browser can refuse the question itself (a permissions policy); that is a no.
  return xr.isSessionSupported(mode).catch(() => false);
}

/**
 * The button that starts and ends the headset session. It stands in for three.js's VRButton,
 * which only ever asks for full VR. Outside a browser with WebXR it says so and does nothing.
 */
export function createEnterButton(renderer: THREE.WebGLRenderer, config: Pick<Config, "land" | "hide">): HTMLElement {
  const sessionOptions = sessionOptionsFor(config);
  const button = document.createElement("button");
  button.id = "enter";
  button.disabled = true;
  button.textContent = "VR NOT SUPPORTED";
  const xr: OfferingXRSystem | undefined = navigator.xr;
  if (!xr) return button;

  let session: XRSession | null = null;
  let mode: SessionMode | null = null;

  // An offer is turned down whenever the viewer does not take it up: not worth a mention.
  const offer = () => mode && xr.offerSession?.(mode, sessionOptions).then(started, () => undefined);

  function started(newSession: XRSession) {
    session = newSession;
    button.textContent = "EXIT VR";
    newSession.addEventListener("end", () => {
      session = null;
      button.textContent = "ENTER VR";
      offer();
    });
    // The session is live from here whether or not three.js can take it on. One it cannot use
    // is ended, so the button never offers to start a second session on top of a stuck one.
    renderer.xr.setSession(newSession).catch((reason: unknown) => {
      reportRefusal(reason);
      void newSession.end();
    });
  }

  void Promise.all([isSupported(xr, "immersive-ar"), isSupported(xr, "immersive-vr")]).then(
    ([arSupported, vrSupported]) => {
      mode = sessionModeFor(arSupported, vrSupported);
      if (!mode) return;
      const supportedMode = mode;
      button.disabled = false;
      button.textContent = "ENTER VR";
      button.addEventListener("click", () => {
        if (session) void session.end();
        else void xr.requestSession(supportedMode, sessionOptions).then(started, reportRefusal);
      });
      offer();
    },
  );
  return button;
}

function reportRefusal(reason: unknown) {
  console.warn("The headset session did not start:", reason);
}
