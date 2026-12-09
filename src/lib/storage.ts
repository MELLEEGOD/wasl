import { passportSchema, type Passport, type Certificate } from "./schemas";
export const emptyPassport = (): Passport => ({
  certificates: [],
  events: [],
  challenges: [],
});
export function readPassport(storage?: Pick<Storage, "getItem">): Passport {
  try {
    const raw = (storage ?? localStorage).getItem("wasl-passport");
    return raw ? passportSchema.parse(JSON.parse(raw)) : emptyPassport();
  } catch {
    return emptyPassport();
  }
}
export function savePassport(
  passport: Passport,
  storage: Pick<Storage, "setItem"> = localStorage,
) {
  storage.setItem(
    "wasl-passport",
    JSON.stringify(passportSchema.parse(passport)),
  );
}
export async function updatePassport(change: (current: Passport) => Passport) {
  const update = () => {
    // Never overwrite unreadable data with an empty passport during a normal visit.
    const raw = localStorage.getItem("wasl-passport");
    const previous = raw
      ? passportSchema.parse(JSON.parse(raw))
      : emptyPassport();
    const next = change(previous);
    savePassport(next);
    return { previous, next };
  };
  // Lock the complete read/modify/write across tabs, including repeat-scan detection.
  return navigator.locks.request("wasl-passport", update);
}
export async function resetPassport() {
  return navigator.locks.request("wasl-passport", () => {
    const next = emptyPassport();
    savePassport(next);
    return next;
  });
}
export function addCertificate(passport: Passport, c: Certificate): Passport {
  // A producer's batch earns rewards once, even after a QR rotates.
  if (
    passport.certificates.some(
      (p) => p.producerId === c.producerId && p.batch === c.batch,
    )
  )
    return passport;
  return passportSchema.parse({
    ...passport,
    certificates: [c, ...passport.certificates],
    events: [
      ...passport.events,
      {
        type: "checkin",
        producerId: c.producerId,
        zone: c.zone,
        timestamp: c.timestamp,
        value: c.multiplier,
      },
    ],
  });
}
