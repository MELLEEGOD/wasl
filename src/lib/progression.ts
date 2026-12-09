import type { Passport } from "./schemas";
import { producers } from "./data";
export const tier = (passport: Passport): "guest" | "explorer" | "patron" =>
  passport.certificates.length >= 5
    ? "patron"
    : passport.certificates.length >= 2
      ? "explorer"
      : "guest";
export function returnPass(passport: Passport) {
  return returnPassYear(passport) !== null;
}
export function returnPassYear(passport: Passport): number | null {
  const farms = new Set<string>();
  for (const c of [...passport.certificates].sort((a, b) =>
    a.timestamp.localeCompare(b.timestamp),
  )) {
    if (
      c.zone !== "moreeb" &&
      c.multiplier > 1 &&
      producers.find((p) => p.id === c.producerId)?.category === "dates"
    )
      farms.add(c.producerId);
    if (farms.size >= 2) {
      const [year, month] = dayKey(Date.parse(c.timestamp))
        .split("-")
        .map(Number);
      return month > 4 ? year + 1 : year;
    }
  }
  return null;
}
export const dayKey = (now = Date.now()) =>
  new Date(now).toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" });
export const challengeKey = (id: string, now = Date.now()) =>
  `${id}:${dayKey(now)}`;
export function riddleIndex(now = Date.now()) {
  return Number(dayKey(now).replaceAll("-", "")) % 2;
}
export function verifyRiddle(answer: string, index: number) {
  const cleaned = answer
    .trim()
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\s+/g, " ");
  return (
    index === 0
      ? ["palm", "palm tree", "نخلة", "النخلة"]
      : ["sadu", "al sadu", "السدو", "سدو"]
  ).includes(cleaned);
}
export function finishChallenge(
  passport: Passport,
  id: string,
  answer: string,
  started: number,
  now = Date.now(),
): Passport {
  const p = producers.find((p) => p.id === id);
  const key = challengeKey(id, now);
  if (
    !p ||
    p.category !== "youth" ||
    !passport.certificates.some((c) => c.producerId === id) ||
    now - started < 60000 ||
    passport.challenges.includes(key) ||
    !verifyRiddle(answer, riddleIndex(now))
  )
    throw new Error("challenge");
  return {
    ...passport,
    challenges: [...passport.challenges, key],
    events: [
      ...passport.events,
      {
        type: "youth",
        producerId: id,
        zone: p.zone,
        timestamp: new Date(now).toISOString(),
        value: 1 / 60,
      },
    ],
  };
}
