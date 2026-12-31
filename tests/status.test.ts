import { describe, expect, it } from "vitest";
import { createStatus } from "../src/web/status";

/** As much of the status line's element as the status writes to, counting each write to its data attributes. */
function fakeElement() {
  const writes: string[] = [];
  const dataset = new Proxy<Record<string, string>>(
    {},
    {
      set(target, name: string, value: string) {
        writes.push(name);
        target[name] = value;
        return true;
      },
    },
  );
  return { element: { textContent: "", dataset } as unknown as HTMLElement, dataset, writes };
}

describe("the status line's room attributes", () => {
  it("says whether landing and hiding are on, how many surfaces there are, and whether depth is live", () => {
    const { element, dataset } = fakeElement();
    const status = createStatus(element);
    status.setRoomSense({ land: true, hide: false, surfaces: 7, depthLive: false });
    expect(dataset).toMatchObject({ land: "on", hide: "off", surfaces: "7", depth: "none" });
    status.setRoomSense({ land: false, hide: true, surfaces: 0, depthLive: true });
    expect(dataset).toMatchObject({ land: "off", hide: "on", surfaces: "0", depth: "live" });
  });

  it("writes only what has changed, since it is told every frame", () => {
    const { element, writes } = fakeElement();
    const status = createStatus(element);
    const sense = { land: true, hide: true, surfaces: 7, depthLive: true };
    status.setRoomSense(sense);
    writes.length = 0;
    status.setRoomSense(sense);
    expect(writes).toEqual([]);
    status.setRoomSense({ ...sense, surfaces: 8 });
    expect(writes).toEqual(["surfaces"]);
  });
});
