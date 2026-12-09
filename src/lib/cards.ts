import { certificateUri } from "./crypto-handshake";
import { producers, zoneNames } from "./data";
import { copy, type Lang } from "./i18n";
import type { Certificate } from "./schemas";
export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function originCard(c: Certificate, lang: Lang): Promise<Blob> {
  const { default: QRCode } = await import("qrcode");
  const p = producers.find((p) => p.id === c.producerId)!;
  const t = copy[lang];
  await Promise.all(
    [
      "500 48px Fraunces",
      "400 48px Amiri",
      '400 24px "IBM Plex Sans Arabic"',
      '400 20px "JetBrains Mono"',
    ].map((font) => document.fonts.load(font)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1500;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#F6F0E4";
  ctx.fillRect(0, 0, 1200, 1500);
  ctx.strokeStyle = "#0D3B3212";
  ctx.lineWidth = 1;
  for (let y = 300; y < 1420; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(300, y - 90, 760, y + 100, 1200, y - 30);
    ctx.stroke();
  }
  ctx.strokeStyle = "#C4AC78";
  ctx.strokeRect(28, 28, 1144, 1444);
  ctx.strokeRect(37, 37, 1126, 1426);
  ctx.setLineDash([2, 9]);
  ctx.beginPath();
  ctx.moveTo(52, 280);
  ctx.lineTo(52, 1380);
  ctx.moveTo(1148, 280);
  ctx.lineTo(1148, 1380);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#0D3B32";
  ctx.fillRect(0, 0, 1200, 240);
  ctx.strokeStyle = "#C6861A";
  ctx.strokeRect(28, 28, 1144, 185);
  ctx.direction = lang === "ar" ? "rtl" : "ltr";
  ctx.textAlign = lang === "ar" ? "right" : "left";
  const x = lang === "ar" ? 1110 : 90;
  ctx.fillStyle = "#F6F0E4";
  ctx.font = lang === "ar" ? "56px Amiri" : "500 48px Fraunces";
  ctx.fillText(t.originTitle, x, 110, 1020);
  ctx.fillStyle = "#E7B85E";
  ctx.font = '23px "IBM Plex Sans Arabic"';
  ctx.fillText(t.passportFolio, x, 170, 1020);
  // Woven diamonds frame the folio; the verification QR remains black on white.
  for (let dx = 0; dx < 1200; dx += 48) {
    ctx.fillStyle = "#9E2A2B";
    ctx.beginPath();
    ctx.moveTo(dx, 254);
    ctx.lineTo(dx + 12, 240);
    ctx.lineTo(dx + 24, 254);
    ctx.lineTo(dx + 12, 268);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#C6861A";
    ctx.beginPath();
    ctx.moveTo(dx + 26, 254);
    ctx.lineTo(dx + 36, 244);
    ctx.lineTo(dx + 46, 254);
    ctx.lineTo(dx + 36, 264);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#0D3B32";
  ctx.font =
    lang === "ar" ? '600 44px "IBM Plex Sans Arabic"' : "500 48px Fraunces";
  ctx.fillText(p.name[lang], x, 365, 1020);
  ctx.font =
    lang === "ar" ? '28px "IBM Plex Sans Arabic"' : '28px "Plus Jakarta Sans"';
  ctx.fillText(zoneNames[p.zone][lang], x, 425, 1020);
  ctx.fillStyle = "#825813";
  ctx.font = '18px "IBM Plex Sans Arabic"';
  ctx.fillText(t.batch, x, 492);
  ctx.fillStyle = "#18221F";
  ctx.font = '26px "JetBrains Mono"';
  ctx.fillText(p.batch, x, 535, 1020);
  ctx.font = '23px "IBM Plex Sans Arabic"';
  ctx.fillText(
    `${t.harvest}: ${p.harvest}  ·  ${new Date(c.timestamp).toLocaleDateString(lang)}`,
    x,
    599,
    1020,
  );
  ctx.fillText(`${t.coordinates}: ${p.lat}, ${p.lng}`, x, 644, 1020);
  ctx.fillStyle = "#526057";
  ctx.font = '24px "IBM Plex Sans Arabic"';
  const words = p.story[lang].split(" ");
  let line = "";
  let lineY = 715;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > 1000 && line) {
      ctx.fillText(line, x, lineY);
      lineY += 38;
      line = word;
    } else line = candidate;
  }
  ctx.fillText(line, x, lineY);
  const foil = ctx.createLinearGradient(175, 910, 415, 1140);
  foil.addColorStop(0, "#F0D699");
  foil.addColorStop(0.4, "#C58D2A");
  foil.addColorStop(0.65, "#F4DFAA");
  foil.addColorStop(1, "#BC8528");
  ctx.save();
  ctx.translate(lang === "ar" ? 900 : 300, 1040);
  ctx.rotate(-0.13);
  ctx.fillStyle = foil;
  ctx.beginPath();
  ctx.arc(0, 0, 116, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#875A17";
  ctx.lineWidth = 2;
  for (const r of [106, 99]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.fillStyle = "#654011";
  ctx.font = "66px Amiri";
  ctx.fillText("وَصْل", 0, 8);
  ctx.font = '14px "JetBrains Mono"';
  ctx.fillText("AL DHAFRA", 0, 44);
  ctx.font = '18px "IBM Plex Sans Arabic"';
  ctx.fillText("✦  أصل  ✦", 0, 74);
  ctx.restore();
  ctx.direction = "ltr";
  ctx.textAlign = "center";
  ctx.fillStyle = "#824325";
  ctx.font = '14px "IBM Plex Sans Arabic"';
  ctx.fillText(t.demoSeal, lang === "ar" ? 900 : 300, 1200, 400);
  const qr = new Image();
  qr.src = await QRCode.toDataURL(certificateUri(c), { width: 440, margin: 3 });
  await qr.decode();
  ctx.drawImage(qr, lang === "ar" ? 100 : 660, 840, 440, 440);
  ctx.fillStyle = "#0D3B32";
  ctx.font = '17px "JetBrains Mono"';
  ctx.fillText(`SHA-256  /  ${c.digest.slice(0, 32)}`, 600, 1340);
  ctx.fillText(c.digest.slice(32), 600, 1372);
  ctx.fillStyle = "#526057";
  ctx.direction = lang === "ar" ? "rtl" : "ltr";
  ctx.font = '20px "IBM Plex Sans Arabic"';
  ctx.fillText(t.demoWarning, 600, 1430, 1020);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("canvas"))),
      "image/png",
    ),
  );
}
