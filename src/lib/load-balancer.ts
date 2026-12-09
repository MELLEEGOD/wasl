import { zones, trafficSchema } from "./schemas";
export type Zone = (typeof zones)[number];
export function balance(counts: Record<Zone, number>) {
  const hubDensity = counts.moreeb / 100;
  return zones.map((zone) => {
    const visitors = counts[zone];
    const capacity = zone === "moreeb" ? 100 : 60;
    const density = visitors / capacity;
    return trafficSchema.parse({
      zone,
      visitors,
      capacity,
      status: density >= 0.8 ? "saturated" : density >= 0.5 ? "busy" : "calm",
      multiplier:
        zone !== "moreeb" && hubDensity >= 0.8 && density < 0.5
          ? Math.min(3, Math.max(1.5, Math.round((3 - density * 3) * 2) / 2))
          : 1,
    });
  });
}
export const positions: Record<Zone, [number, number]> = {
  moreeb: [390, 260],
  mezairaa: [340, 115],
  qutuf: [180, 150],
  tal: [480, 200],
  hameem: [695, 130],
};
const links: [Zone, Zone, number][] = [
  ["moreeb", "mezairaa", 28],
  ["moreeb", "tal", 16],
  ["mezairaa", "qutuf", 21],
  ["mezairaa", "tal", 30],
  ["tal", "hameem", 59],
  ["mezairaa", "hameem", 63],
];
export function route(from: Zone, to: Zone): { path: Zone[]; km: number } {
  const distances = Object.fromEntries(
    zones.map((z) => [z, z === from ? 0 : Infinity]),
  ) as Record<Zone, number>;
  const paths: Partial<Record<Zone, Zone[]>> = { [from]: [from] };
  const left = new Set<Zone>(zones);
  while (left.size) {
    const next = [...left].sort((a, b) => distances[a] - distances[b])[0];
    left.delete(next);
    if (next === to) return { path: paths[to]!, km: distances[to] };
    for (const [a, b, km] of links) {
      const other = a === next ? b : b === next ? a : null;
      if (other && distances[next] + km < distances[other]) {
        distances[other] = distances[next] + km;
        paths[other] = [...paths[next]!, other];
      }
    }
  }
  return { path: [], km: 0 };
}
