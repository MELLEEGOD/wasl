import {
  certificateSchema,
  handshakeSchema,
  type Certificate,
  type Handshake,
} from "./schemas";
import { producers } from "./data";
export const bucketAt = (now = Date.now()) => Math.floor(now / 30000);
export async function sha256(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
function encode(value: unknown) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(value))))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
function decode(value: string): unknown {
  if (value.length > 12000 || !/^[\w-]+$/.test(value))
    throw new Error("invalid");
  return JSON.parse(
    decodeURIComponent(
      escape(atob(value.replaceAll("-", "+").replaceAll("_", "/"))),
    ),
  );
}
const signature = (
  p: { producerId: string; batchId: string; timeBucket: number },
  salt: string,
) =>
  sha256(
    JSON.stringify({
      producerId: p.producerId,
      batchId: p.batchId,
      timeBucket: p.timeBucket,
      secretSalt: salt,
    }),
  );
export async function generateHandshake(producerId: string, now = Date.now()) {
  const producer = producers.find((p) => p.id === producerId);
  if (!producer) throw new Error("unknown");
  const payload = {
    producerId,
    batchId: producer.batch,
    timeBucket: bucketAt(now),
  };
  return `wasl://handshake/${encode({ ...payload, signature: await signature(payload, producer.salt) })}`;
}
export async function verifyHandshake(
  uri: string,
  now = Date.now(),
): Promise<Handshake> {
  if (!uri.startsWith("wasl://handshake/")) throw new Error("invalid");
  const payload = handshakeSchema.parse(decode(uri.slice(17)));
  const producer = producers.find((p) => p.id === payload.producerId);
  if (!producer || producer.batch !== payload.batchId)
    throw new Error("unknown");
  if (
    payload.timeBucket !== bucketAt(now) &&
    payload.timeBucket !== bucketAt(now) - 1
  )
    throw new Error("expired");
  if ((await signature(payload, producer.salt)) !== payload.signature)
    throw new Error("tampered");
  return payload;
}
export async function tamperHandshake(uri: string) {
  const p = handshakeSchema.parse(decode(uri.slice(17)));
  p.signature = (p.signature[0] === "0" ? "1" : "0") + p.signature.slice(1);
  return `wasl://handshake/${encode(p)}`;
}
const certificateContent = (c: Omit<Certificate, "digest">) =>
  JSON.stringify({
    id: c.id,
    producerId: c.producerId,
    batch: c.batch,
    timestamp: c.timestamp,
    multiplier: c.multiplier,
    zone: c.zone,
  });
export async function mintCertificate(
  handshake: Handshake,
  multiplier: number,
  now = Date.now(),
): Promise<Certificate> {
  const p = producers.find((p) => p.id === handshake.producerId);
  if (!p) throw new Error("unknown");
  const c = {
    id: crypto.randomUUID(),
    producerId: p.id,
    batch: p.batch,
    timestamp: new Date(now).toISOString(),
    multiplier,
    zone: p.zone,
  };
  return certificateSchema.parse({
    ...c,
    digest: await sha256(certificateContent(c)),
  });
}
export async function verifyCertificate(input: unknown) {
  const parsed = certificateSchema.safeParse(input);
  if (!parsed.success) return false;
  const p = producers.find((p) => p.id === parsed.data.producerId);
  return (
    !!p &&
    p.batch === parsed.data.batch &&
    p.zone === parsed.data.zone &&
    parsed.data.digest === (await sha256(certificateContent(parsed.data)))
  );
}
export const certificateUri = (c: Certificate) =>
  `wasl://certificate/${encode(c)}`;
export const readCertificateUri = (uri: string) => {
  if (!uri.startsWith("wasl://certificate/")) throw new Error("invalid");
  return certificateSchema.parse(decode(uri.slice(19)));
};
