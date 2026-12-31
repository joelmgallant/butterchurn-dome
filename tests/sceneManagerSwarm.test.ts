import { describe, expect, it } from "vitest";
import { frame, setUp } from "./sceneManagerFixture";

describe("createSceneManager with the swarm", () => {
  it("starts the swarm in the formation the page opens in, before it is drawn", () => {
    const { created, shifts, manager } = setUp("fountain");
    expect(created).toEqual(["swarm"]);
    expect(shifts).toEqual([{ formation: "fountain", attached: false }]);
    expect(manager.current()).toBe("fountain");
  });

  it("asks the swarm to shift between two formations: no swap, no curtain, and reported at once", () => {
    const { root, created, updated, changes, shifts, manager } = setUp("particles");
    const swarmObject = root.children[0];
    let timesAttached = 0;
    swarmObject.addEventListener("added", () => {
      timesAttached += 1;
    });
    manager.next();
    expect(manager.current()).toBe("orb");
    expect(manager.brightness()).toBe(1);
    expect(shifts[shifts.length - 1]).toEqual({ formation: "orb", attached: true });
    expect(changes).toEqual(["particles", "orb"]);
    manager.update(frame(0.25));
    expect(manager.brightness()).toBe(1);
    expect(root.children).toEqual([swarmObject]);
    // Attached afresh, the swarm would be placed again and jump: it must stay as it is.
    expect(timesAttached).toBe(0);
    expect(created).toEqual(["swarm"]);
    expect(updated).toEqual(["orb"]);
  });

  it("counts every frame of a flow: there is no swap whose stall would need dropping", () => {
    const { manager } = setUp("terrain");
    manager.next();
    manager.update(frame(0.5));
    manager.update(frame(4));
    expect(manager.current()).toBe("particles");
    expect(manager.brightness()).toBe(0);
    manager.next();
    manager.update(frame(0.25));
    expect(manager.current()).toBe("orb");
    expect(manager.brightness()).toBeCloseTo(0.5);
  });

  it("fades into the swarm, telling it the formation while it is still out of sight", () => {
    const { root, created, changes, shifts, manager } = setUp("terrain");
    manager.next();
    manager.update(frame(0.25));
    expect(manager.brightness()).toBeCloseTo(0.5);
    expect(created).toEqual(["terrain"]);
    manager.update(frame(0.25));
    expect(manager.current()).toBe("particles");
    expect(manager.brightness()).toBe(0);
    expect(created).toEqual(["terrain", "swarm"]);
    expect(shifts).toEqual([{ formation: "particles", attached: false }]);
    expect(root.children).toHaveLength(1);
    expect(changes).toEqual(["terrain", "particles"]);
  });

  it("fades out of the swarm and back into it at another formation, through black both times", () => {
    const { root, created, shifts, manager } = setUp("vortex");
    const swarmObject = root.children[0];
    manager.request("dome");
    manager.update(frame(0.25));
    expect(manager.current()).toBe("vortex");
    expect(manager.brightness()).toBeCloseTo(0.5);
    manager.update(frame(0.25));
    expect(manager.current()).toBe("dome");
    expect(root.children[0]).not.toBe(swarmObject);

    manager.update(frame(1));
    manager.update(frame(1));
    manager.request("orb");
    manager.update(frame(1));
    expect(manager.current()).toBe("orb");
    expect(root.children).toEqual([swarmObject]);
    expect(created).toEqual(["swarm", "dome"]);
    expect(shifts[shifts.length - 1]).toEqual({ formation: "orb", attached: false });
  });

  it("reports the formation at rest only when one is showing and nothing is changing", () => {
    const { swarmShifting, manager } = setUp("terrain");
    expect(manager.restingFormation()).toBeNull();
    manager.next();
    expect(manager.restingFormation()).toBeNull();
    manager.update(frame(0.5));
    manager.update(frame(0.5));
    // Swapped in and fading up from black: showing, but not at rest yet.
    expect(manager.current()).toBe("particles");
    expect(manager.restingFormation()).toBeNull();
    manager.update(frame(0.5));
    expect(manager.restingFormation()).toBe("particles");

    swarmShifting.now = true;
    expect(manager.restingFormation()).toBeNull();
    swarmShifting.now = false;
    manager.request("dome");
    expect(manager.restingFormation()).toBeNull();
  });
});
