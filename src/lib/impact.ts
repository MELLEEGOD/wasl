import { eventSchema, zones, type LedgerEvent } from "./schemas";
export function impact(input: LedgerEvent[]) {
  const events = input.map((e) => eventSchema.parse(e));
  const checkins = events.filter((e) => e.type === "checkin");
  const outer = checkins.filter((e) => e.zone !== "moreeb").length;
  return {
    offHubVisits: outer,
    certificates: checkins.length,
    redistributed: checkins.length
      ? Math.round((outer / checkins.length) * 100)
      : 0,
    reorders: events.filter((e) => e.type === "reorder").length,
    youthCredits: events.filter((e) => e.type === "youth").length,
    youthHours: events
      .filter((e) => e.type === "youth")
      .reduce((s, e) => s + e.value, 0),
  };
}
export function exportRows(events: LedgerEvent[]) {
  const validated = events.map((e) => eventSchema.parse(e));
  return zones.map((zone) => {
    const e = validated.filter((e) => e.zone === zone);
    return {
      zone,
      certificates: e.filter((e) => e.type === "checkin").length,
      reorders: e.filter((e) => e.type === "reorder").length,
      youthCredits: e.filter((e) => e.type === "youth").length,
      youthHours: Number(
        e
          .filter((e) => e.type === "youth")
          .reduce((s, v) => s + v.value, 0)
          .toFixed(4),
      ),
    };
  });
}
export const exportJson = (events: LedgerEvent[]) =>
  JSON.stringify(exportRows(events), null, 2);
export function exportCsv(events: LedgerEvent[]) {
  const rows = exportRows(events);
  return [
    "zone,certificates,reorders,youthCredits,youthHours",
    ...rows.map((r) =>
      [r.zone, r.certificates, r.reorders, r.youthCredits, r.youthHours].join(
        ",",
      ),
    ),
  ].join("\r\n");
}
