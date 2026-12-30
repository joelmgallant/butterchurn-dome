import { describe, expect, it } from "vitest";
import { frame, setUp } from "./sceneManagerFixture";

describe("createSceneManager", () => {
  it("attaches the starting scene and reports it", () => {
    const { root, created, changes, manager } = setUp("shards");
    expect(created).toEqual(["shards"]);
    expect(root.children).toHaveLength(1);
    expect(manager.current()).toBe("shards");
    expect(changes).toEqual(["shards"]);
    expect(manager.brightness()).toBe(1);
  });

  it("keeps exactly one scene attached and updates only that one", () => {
    const { root, created, updated, changes, manager } = setUp("dome");
    const domeObject = root.children[0];
    manager.next();
    manager.update(frame(0.25));
    expect(manager.current()).toBe("dome");
    expect(manager.brightness()).toBeCloseTo(0.5);
    expect(root.children).toEqual([domeObject]);
    expect(created).toEqual(["dome"]);

    manager.update(frame(0.25));
    expect(manager.current()).toBe("tunnel");
    expect(root.children).toHaveLength(1);
    expect(root.children[0]).not.toBe(domeObject);
    expect(created).toEqual(["dome", "tunnel"]);
    expect(changes).toEqual(["dome", "tunnel"]);
    expect(updated).toEqual(["dome", "tunnel"]);
  });

  it("can attach the scene being drawn afresh, so it is placed again where the viewer now is", () => {
    const { root, created, changes, manager } = setUp("orb");
    const orbObject = root.children[0];
    let timesAttached = 0;
    orbObject.addEventListener("added", () => {
      timesAttached += 1;
    });
    manager.placeAgain();
    expect(timesAttached).toBe(1);
    expect(root.children).toEqual([orbObject]);
    expect(created).toEqual(["swarm"]);
    expect(changes).toEqual(["orb"]);
    expect(manager.brightness()).toBe(1);
  });

  it("places the scene that is showing, not the one being headed for, when asked mid-change", () => {
    const { root, manager } = setUp("dome");
    const domeObject = root.children[0];
    manager.next();
    manager.update(frame(0.25));
    manager.placeAgain();
    expect(root.children).toEqual([domeObject]);
    expect(manager.brightness()).toBeCloseTo(0.5);
  });

  it("creates each scene once and reuses it", () => {
    const { root, created, manager } = setUp("dome");
    const domeObject = root.children[0];
    manager.request("tunnel");
    manager.update(frame(1));
    manager.update(frame(1));
    manager.request("dome");
    manager.update(frame(1));
    expect(manager.current()).toBe("dome");
    expect(root.children).toEqual([domeObject]);
    expect(created).toEqual(["dome", "tunnel"]);
  });
});
