import { describe, expect, it } from "vitest";
import { readRoute, routeHref } from "../../src/lib/navigation";
import { producers } from "../../src/lib/data";

describe("static and offline screen routes", () => {
  it("round-trips each screen and every real host", () => {
    for (const view of ["explore", "passport", "impact"] as const)
      expect(readRoute(routeHref(view)).view).toBe(view);
    for (const { id } of producers)
      expect(readRoute(routeHref("host", id))).toEqual({
        view: "host",
        hostId: id,
      });
    expect(readRoute("#/host")).toEqual({
      view: "host",
      hostId: producers[0].id,
    });
    expect(readRoute("#/passport", "sadu").hostId).toBe("sadu");
  });

  it("keeps ordinary anchors on Explore and rejects unknown routes and hosts", () => {
    for (const hash of [
      "",
      "#main",
      "#oasis-map",
      "#/unknown",
      "#/host/missing",
      "#/host/%",
      "#/host/dabbas/extra",
      "#passport",
    ])
      expect(readRoute(hash)).toEqual({
        view: "explore",
        hostId: producers[0].id,
      });
  });
});
