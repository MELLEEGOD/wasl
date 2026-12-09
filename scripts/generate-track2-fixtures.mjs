import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "vite";
import QRCode from "qrcode";
const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
});
try {
  const { generateHandshake, tamperHandshake } = await server.ssrLoadModule(
    "/src/lib/crypto-handshake.ts",
  );
  const { producers } = await server.ssrLoadModule("/src/lib/data.ts");
  await mkdir("fixtures/generated", { recursive: true });
  const valid = await generateHandshake("dabbas");
  const entries = {
    valid,
    expired: await generateHandshake("dabbas", Date.now() - 90000),
    tampered: await tamperHandshake(valid),
  };
  for (const [name, uri] of Object.entries(entries))
    await QRCode.toFile(`fixtures/generated/${name}.png`, uri, {
      width: 850,
      margin: 3,
    });
  const events = Array.from({ length: 75 }, (_, i) => {
    const p = producers[i % producers.length];
    return {
      type: i % 4 === 0 ? "reorder" : "checkin",
      producerId: p.id,
      zone: p.zone,
      timestamp: new Date(Date.now() - i * 60000).toISOString(),
      value: 1,
    };
  });
  await writeFile(
    "fixtures/generated/ledger.json",
    JSON.stringify(events, null, 2),
  );
  await writeFile(
    "fixtures/generated/payloads.json",
    JSON.stringify(
      { ...entries, generatedAt: new Date().toISOString() },
      null,
      2,
    ),
  );
  console.log(
    "Generated 3 QR PNGs and 75 synthetic events. Valid QR expires within 60 seconds; regenerate before manual scanning.",
  );
} finally {
  await server.close();
}
