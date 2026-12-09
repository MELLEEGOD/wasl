import { describe, it, expect } from "vitest";
import {
  generateHandshake,
  verifyHandshake,
  tamperHandshake,
  bucketAt,
  sha256,
  mintCertificate,
  verifyCertificate,
  certificateUri,
  readCertificateUri,
} from "../../src/lib/crypto-handshake";
import { producers, initialCounts } from "../../src/lib/data";
import {
  producerSchema,
  certificateSchema,
  handshakeSchema,
  trafficSchema,
  passportSchema,
  eventSchema,
  zones,
} from "../../src/lib/schemas";
import { balance, route } from "../../src/lib/load-balancer";
import {
  emptyPassport,
  readPassport,
  savePassport,
  addCertificate,
} from "../../src/lib/storage";
import {
  tier,
  returnPass,
  returnPassYear,
  verifyRiddle,
  finishChallenge,
  challengeKey,
  riddleIndex,
  dayKey,
} from "../../src/lib/progression";
import {
  impact,
  exportCsv,
  exportJson,
  exportRows,
} from "../../src/lib/impact";
import { copy } from "../../src/lib/i18n";
const now = 1800000000000;
describe("fixed off-season validity", () => {
  it.each([
    ["2026-01-01T10:00:00Z", 2026],
    ["2026-04-30T10:00:00Z", 2026],
    ["2026-05-01T10:00:00Z", 2027],
    ["2026-12-02T10:00:00Z", 2027],
  ])("freezes return year at unlock on %s", async (timestamp, year) => {
    const p = emptyPassport();
    p.certificates = [
      { ...(await cert("dabbas", 2)), timestamp },
      { ...(await cert("khalas", 2)), timestamp },
    ];
    expect(returnPassYear(p)).toBe(year);
  });
  it("has no validity period without eligible visits", () =>
    expect(returnPassYear(emptyPassport())).toBeNull());
});
async function cert(id = "dabbas", multiplier = 1) {
  return mintCertificate(
    await verifyHandshake(await generateHandshake(id, now), now),
    multiplier,
    now,
  );
}
describe("rotating handshake trust boundary", () => {
  it.each(producers.map((p) => p.id))(
    "round trips known host %s",
    async (id) => {
      const uri = await generateHandshake(id, now);
      expect((await verifyHandshake(uri, now)).producerId).toBe(id);
    },
  );
  it.each([0, 1, 15000, 29999])(
    "accepts current bucket offset %i",
    async (offset) => {
      expect(
        await verifyHandshake(
          await generateHandshake("dabbas", now),
          now + offset,
        ),
      ).toBeDefined();
    },
  );
  it.each([30000, 45000, 59999])(
    "accepts prior bucket at offset %i",
    async (offset) => {
      expect(
        await verifyHandshake(
          await generateHandshake("dabbas", now),
          now + offset,
        ),
      ).toBeDefined();
    },
  );
  it.each([60000, 60001, 90000, 86400000])(
    "rejects expired offset %i",
    async (offset) => {
      await expect(
        verifyHandshake(await generateHandshake("dabbas", now), now + offset),
      ).rejects.toThrow("expired");
    },
  );
  it("rejects a future bucket", async () => {
    await expect(
      verifyHandshake(await generateHandshake("dabbas", now + 30000), now),
    ).rejects.toThrow("expired");
  });
  it("is deterministic within a bucket", async () => {
    expect(await generateHandshake("dabbas", now)).toBe(
      await generateHandshake("dabbas", now + 29999),
    );
  });
  it("changes on rotation", async () => {
    expect(await generateHandshake("dabbas", now)).not.toBe(
      await generateHandshake("dabbas", now + 30000),
    );
  });
  it("detects tampered digest", async () => {
    await expect(
      verifyHandshake(
        await tamperHandshake(await generateHandshake("dabbas", now)),
        now,
      ),
    ).rejects.toThrow("tampered");
  });
  it.each([
    "https://evil.test",
    "wasl://handshake/{}",
    "wasl://handshake/!!!!",
    "wasl://handshake/",
    "wasl://handshake/" + "x".repeat(13000),
  ])("rejects malformed payload %s", async (uri) => {
    await expect(verifyHandshake(uri, now)).rejects.toThrow();
  });
  it("rejects unknown producer generation", async () => {
    await expect(generateHandshake("unknown")).rejects.toThrow("unknown");
  });
  it("uses SHA-256 known vector", async () => {
    expect(await sha256("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
  it("handles exact time boundary", () => {
    expect(bucketAt(29999)).toBe(0);
    expect(bucketAt(30000)).toBe(1);
  });
  it("rejects changed producer and batch independently", async () => {
    const uri = await generateHandshake("dabbas", now);
    const payload = JSON.parse(
      atob(uri.slice(17).replaceAll("-", "+").replaceAll("_", "/")),
    );
    payload.producerId = "khalas";
    payload.batchId = producers[1].batch;
    const changed =
      "wasl://handshake/" +
      btoa(JSON.stringify(payload))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replaceAll("=", "");
    await expect(verifyHandshake(changed, now)).rejects.toThrow("tampered");
  });
});
describe("certificates and storage", () => {
  it("mints a verifiable certificate and URI", async () => {
    const c = await cert();
    expect(await verifyCertificate(c)).toBe(true);
    expect(readCertificateUri(certificateUri(c))).toEqual(c);
  });
  it.each([
    "batch",
    "timestamp",
    "multiplier",
    "zone",
    "producerId",
    "digest",
  ] as const)("detects changed certificate %s", async (key) => {
    const c = await cert();
    const changed = {
      ...c,
      [key]:
        key === "multiplier"
          ? 3
          : key === "zone"
            ? "qutuf"
            : key === "timestamp"
              ? new Date(now + 1000).toISOString()
              : key === "digest"
                ? "0".repeat(64)
                : "changed",
    };
    expect(await verifyCertificate(changed)).toBe(false);
  });
  it("rejects malformed gift URI", () => {
    expect(() => readCertificateUri("https://x")).toThrow();
  });
  it("deduplicates producer batch across QR rotations", async () => {
    const c = await cert();
    const a = addCertificate(emptyPassport(), c);
    expect(addCertificate(a, { ...c, id: crypto.randomUUID() })).toBe(a);
    expect(a.events).toHaveLength(1);
  });
  it("allows different producers", async () => {
    const p = addCertificate(
      addCertificate(emptyPassport(), await cert()),
      await cert("khalas"),
    );
    expect(p.certificates).toHaveLength(2);
  });
  it("loads absent storage as empty", () => {
    expect(readPassport({ getItem: () => null })).toEqual(emptyPassport());
  });
  it("contains corrupted JSON", () => {
    expect(readPassport({ getItem: () => "{bad" })).toEqual(emptyPassport());
  });
  it("contains schema-invalid stored data", () => {
    expect(readPassport({ getItem: () => '{"certificates":[]}' })).toEqual(
      emptyPassport(),
    );
  });
  it("contains blocked reads", () => {
    expect(
      readPassport({
        getItem: () => {
          throw new Error("denied");
        },
      }),
    ).toEqual(emptyPassport());
  });
  it("does not hide write failure", () => {
    expect(() =>
      savePassport(emptyPassport(), {
        setItem: () => {
          throw new Error("quota");
        },
      }),
    ).toThrow("quota");
  });
  it("round trips the entire passport", async () => {
    const p = addCertificate(emptyPassport(), await cert());
    let raw = "";
    savePassport(p, {
      setItem: (_key, value) => {
        raw = value;
      },
    });
    expect(readPassport({ getItem: () => raw })).toEqual(p);
  });
});
describe("load balancing and offline routes", () => {
  it("does not boost ordinary conditions", () => {
    expect(balance(initialCounts).every((z) => z.multiplier === 1)).toBe(true);
  });
  it("redistributes hub surge to quiet outer oases", () => {
    const b = balance({ ...initialCounts, moreeb: 95 });
    expect(
      b.filter((z) => z.zone !== "moreeb").every((z) => z.multiplier >= 1.5),
    ).toBe(true);
    expect(b[0].multiplier).toBe(1);
  });
  it("does not boost a saturated destination", () => {
    expect(
      balance({ ...initialCounts, moreeb: 90, qutuf: 60 })[2].multiplier,
    ).toBe(1);
  });
  it.each([0, 5, 15, 29])(
    "keeps sparse destination rewards bounded at %i visitors",
    (count) => {
      const z = balance({ ...initialCounts, moreeb: 100, hameem: count })[4];
      expect(z.multiplier).toBeGreaterThanOrEqual(1.5);
      expect(z.multiplier).toBeLessThanOrEqual(3);
    },
  );
  it("reacts at the hub threshold", () => {
    expect(balance({ ...initialCounts, moreeb: 79 })[1].multiplier).toBe(1);
    expect(
      balance({ ...initialCounts, moreeb: 80 })[1].multiplier,
    ).toBeGreaterThan(1);
  });
  it("does not reward a destination at 50 percent", () => {
    expect(
      balance({ ...initialCounts, moreeb: 95, qutuf: 30 })[2].multiplier,
    ).toBe(1);
  });
  it("rejects negative density", () => {
    expect(() => balance({ ...initialCounts, moreeb: -1 })).toThrow();
  });
  it.each(zones)("routes offline from hub to %s", (zone) => {
    const r = route("moreeb", zone);
    expect(r.path[0]).toBe("moreeb");
    expect(r.path.at(-1)).toBe(zone);
    expect(r.km).toBeGreaterThanOrEqual(0);
  });
  it("finds the shorter path to Hameem", () => {
    expect(route("moreeb", "hameem")).toEqual({
      path: ["moreeb", "tal", "hameem"],
      km: 75,
    });
  });
  it("has zero distance to the same zone", () => {
    expect(route("qutuf", "qutuf")).toEqual({ path: ["qutuf"], km: 0 });
  });
});
describe("progression, daily youth credit and return pass", () => {
  it.each([
    ["palm", 0],
    [" PALM TREE ", 0],
    ["النَّخْلَة", 0],
    ["sadu", 1],
    ["Al Sadu", 1],
    ["السدو", 1],
  ] as const)("accepts bilingual answer %s", (answer, index) => {
    expect(verifyRiddle(answer, index)).toBe(true);
  });
  it.each(["", "date", "<script>", "x".repeat(200)])(
    "rejects wrong answer %s",
    (answer) => {
      expect(verifyRiddle(answer, 0)).toBe(false);
    },
  );
  it("starts at guest", () => expect(tier(emptyPassport())).toBe("guest"));
  it("advances at two producers", async () => {
    const p = addCertificate(
      addCertificate(emptyPassport(), await cert()),
      await cert("khalas"),
    );
    expect(tier(p)).toBe("explorer");
  });
  it("advances at five producers", async () => {
    const p = emptyPassport();
    p.certificates = await Promise.all(
      producers.slice(0, 5).map((p) => cert(p.id)),
    );
    expect(tier(p)).toBe("patron");
  });
  it("unlocks two boosted off-hub date farms", async () => {
    const p = emptyPassport();
    p.certificates = [await cert("dabbas", 2), await cert("khalas", 2)];
    expect(returnPass(p)).toBe(true);
  });
  it("does not unlock with one farm or unboosted farms", async () => {
    const p = emptyPassport();
    p.certificates = [await cert("dabbas", 2)];
    expect(returnPass(p)).toBe(false);
    p.certificates.push(await cert("khalas", 1));
    expect(returnPass(p)).toBe(false);
  });
  it("does not count honey as date farms", async () => {
    const p = emptyPassport();
    p.certificates = [await cert("dabbas", 2), await cert("sidr", 2)];
    expect(returnPass(p)).toBe(false);
  });
  it("records one minute of youth hosting after story and correct riddle", async () => {
    const p = addCertificate(emptyPassport(), await cert("guide"));
    const answer = riddleIndex(now) === 0 ? "palm" : "sadu";
    const next = finishChallenge(p, "guide", answer, now - 60000, now);
    expect(next.events.at(-1)?.value).toBe(1 / 60);
    expect(next.challenges).toContain(challengeKey("guide", now));
  });
  it("rejects skipped story minute", async () => {
    const p = addCertificate(emptyPassport(), await cert("guide"));
    expect(() =>
      finishChallenge(p, "guide", "palm", now - 59999, now),
    ).toThrow();
  });
  it("requires an actual youth certificate", () => {
    expect(() =>
      finishChallenge(emptyPassport(), "guide", "palm", now - 60000, now),
    ).toThrow();
  });
  it("rejects repeat daily credits", async () => {
    const p = addCertificate(emptyPassport(), await cert("guide"));
    const answer = riddleIndex(now) === 0 ? "palm" : "sadu";
    const next = finishChallenge(p, "guide", answer, now - 60000, now);
    expect(() =>
      finishChallenge(next, "guide", answer, now - 60000, now),
    ).toThrow();
  });
  it("uses UAE day boundary", () => {
    expect(dayKey(Date.parse("2026-12-02T20:01:00Z"))).toBe("2026-12-03");
  });
});
describe("schemas, localization and privacy", () => {
  it("has exactly ten culturally labelled profiles", () => {
    expect(producers).toHaveLength(10);
    expect(new Set(producers.map((p) => p.id)).size).toBe(10);
  });
  it.each(zones)("covers zone %s", (zone) => {
    expect(producers.some((p) => p.zone === zone)).toBe(true);
  });
  it("has translation key parity and populated Arabic values", () => {
    expect(Object.keys(copy.ar).sort()).toEqual(Object.keys(copy.en).sort());
    for (const value of Object.values(copy.ar))
      expect(value.trim().length).toBeGreaterThan(0);
  });
  it.each([
    { ...producers[0], lat: 100 },
    { ...producers[0], phone: "javascript:alert(1)" },
    { ...producers[0], zone: "unknown" },
    { ...producers[0], extra: "x" },
    { ...producers[0], salt: "short" },
  ])("rejects invalid producer %#", (p) =>
    expect(producerSchema.safeParse(p).success).toBe(false),
  );
  it("rejects extra handshake properties", () => {
    expect(
      handshakeSchema.safeParse({
        producerId: "x",
        batchId: "y",
        timeBucket: 1,
        signature: "a".repeat(64),
        secret: "leak",
      }).success,
    ).toBe(false);
  });
  it("rejects invalid certificate multiplier", async () => {
    expect(
      certificateSchema.safeParse({ ...(await cert()), multiplier: 4 }).success,
    ).toBe(false);
  });
  it("rejects negative capacity", () => {
    expect(
      trafficSchema.safeParse({
        zone: "moreeb",
        visitors: 1,
        capacity: 0,
        multiplier: 1,
        status: "calm",
      }).success,
    ).toBe(false);
  });
  it("rejects events with visitor identifiers", () => {
    expect(
      eventSchema.safeParse({
        type: "checkin",
        producerId: "dabbas",
        zone: "mezairaa",
        timestamp: new Date(now).toISOString(),
        value: 1,
        visitorId: "secret",
      }).success,
    ).toBe(false);
  });
  it("validates empty passport shape", () =>
    expect(passportSchema.parse(emptyPassport())).toEqual(emptyPassport()));
  it("reports zero rather than NaN without visits", () => {
    expect(impact([])).toEqual({
      offHubVisits: 0,
      certificates: 0,
      redistributed: 0,
      reorders: 0,
      youthCredits: 0,
      youthHours: 0,
    });
  });
  it("computes off-hub share and counts separately", () => {
    const events = [
      {
        type: "checkin" as const,
        producerId: "dates",
        zone: "moreeb" as const,
        timestamp: new Date(now).toISOString(),
        value: 1,
      },
      {
        type: "checkin" as const,
        producerId: "dabbas",
        zone: "mezairaa" as const,
        timestamp: new Date(now).toISOString(),
        value: 2,
      },
      {
        type: "reorder" as const,
        producerId: "dabbas",
        zone: "mezairaa" as const,
        timestamp: new Date(now).toISOString(),
        value: 1,
      },
    ];
    expect(impact(events)).toMatchObject({
      offHubVisits: 1,
      certificates: 2,
      redistributed: 50,
      reorders: 1,
    });
    expect(impact([...events, events[0]])).toMatchObject({
      offHubVisits: 1,
      certificates: 3,
      redistributed: 33,
    });
  });
  it("strips timestamps and individual profile ids from both exports", async () => {
    const events = addCertificate(emptyPassport(), await cert()).events;
    for (const content of [exportCsv(events), exportJson(events)]) {
      expect(content).not.toContain("dabbas");
      expect(content).not.toContain("timestamp");
      expect(content).not.toContain(new Date(now).toISOString());
    }
    expect(exportRows(events)).toHaveLength(5);
    expect(JSON.parse(exportJson(events))[1].certificates).toBe(1);
  });
  it("CSV has stable header and five zone rows", () => {
    expect(exportCsv([]).split("\r\n")).toHaveLength(6);
    expect(exportCsv([]).split("\r\n")[0]).toBe(
      "zone,certificates,reorders,youthCredits,youthHours",
    );
  });
});
