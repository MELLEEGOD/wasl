import { producers } from "./data";

export type View = "explore" | "passport" | "host" | "impact";
export type Route = { view: View; hostId: string };

// Hash routes keep direct links available on static hosting and offline.
export function readRoute(hash: string, previousHost = producers[0].id): Route {
  const hostId = hash.startsWith("#/host/") ? hash.slice(7) : "";
  if (producers.some((producer) => producer.id === hostId))
    return { view: "host", hostId };
  const view = hash.startsWith("#/") ? hash.slice(2) : "";
  return {
    view: ["passport", "host", "impact"].includes(view)
      ? (view as View)
      : "explore",
    hostId: previousHost,
  };
}

export function routeHref(view: View, hostId = producers[0].id): string {
  return view === "host" ? `#/host/${hostId}` : `#/${view}`;
}
