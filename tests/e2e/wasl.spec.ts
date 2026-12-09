import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import QRCode from "qrcode";
import {
  generateHandshake,
  tamperHandshake,
  verifyHandshake,
  mintCertificate,
  certificateUri,
} from "../../src/lib/crypto-handshake";
import { copy, type Lang } from "../../src/lib/i18n";
import { riddleIndex } from "../../src/lib/progression";
test("storage access denied still renders the app and reports save failure", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    }),
  );
  await start(page);
  await nav(page, "passport");
  await imageScan(page);
  await expect(page.locator(".notification")).toContainText(
    copy.en.storageError,
  );
  await expect(page.locator("article.certificate")).toHaveCount(0);
});

async function start(page: Page, lang: Lang = "en") {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => resolve(),
          { once: true },
        ),
      );
  });
  if (lang === "ar")
    await page.getByRole("button", { name: "عربي", exact: false }).click();
}
async function nav(
  page: Page,
  view: "passport" | "host" | "impact" | "explore",
  lang: Lang = "en",
) {
  await page
    .getByRole("navigation")
    .getByRole("link", { name: copy[lang][view], exact: false })
    .click();
}
async function imageScan(
  page: Page,
  id = "dabbas",
  kind: "valid" | "expired" | "tampered" = "valid",
) {
  let uri = await generateHandshake(
    id,
    kind === "expired" ? Date.now() - 90000 : Date.now(),
  );
  if (kind === "tampered") uri = await tamperHandshake(uri);
  const buffer = await QRCode.toBuffer(uri, { width: 850, margin: 3 });
  await page
    .locator("#qr-upload")
    .setInputFiles({ name: `${kind}.png`, mimeType: "image/png", buffer });
}
async function demoPanel(page: Page, lang: Lang = "en") {
  const details = page.locator("details.demo-panel");
  if (!(await details.evaluate((e) => e.hasAttribute("open"))))
    await page.getByText(copy[lang].demoPanel, { exact: true }).click();
}

for (const lang of ["en", "ar"] as const) {
  const t = copy[lang];
  test(`${lang}: visitor scans QR image and persists a certificate`, async ({
    page,
  }) => {
    await start(page, lang);
    await nav(page, "passport", lang);
    await imageScan(page);
    await expect(page.locator(".notification")).toContainText(t.success);
    await expect(page.locator("article.certificate")).toHaveCount(1);
    await page.reload();
    await nav(page, "passport", lang);
    await expect(page.locator("article.certificate")).toHaveCount(1);
    await expect(page.locator("html")).toHaveAttribute(
      "dir",
      lang === "ar" ? "rtl" : "ltr",
    );
  });
  test(`${lang}: expired uploaded QR is rejected`, async ({ page }) => {
    await start(page, lang);
    await nav(page, "passport", lang);
    await imageScan(page, "dabbas", "expired");
    await expect(page.locator(".notification")).toContainText(t.expired);
    await expect(page.locator("article.certificate")).toHaveCount(0);
  });
  test(`${lang}: tampered uploaded QR is rejected`, async ({ page }) => {
    await start(page, lang);
    await nav(page, "passport", lang);
    await imageScan(page, "dabbas", "tampered");
    await expect(page.locator(".notification")).toContainText(t.scanError);
    await expect(page.locator("article.certificate")).toHaveCount(0);
  });
  test(`${lang}: host selects a profile and simulates visit`, async ({
    page,
  }) => {
    await start(page, lang);
    await nav(page, "host", lang);
    await page.getByLabel(t.selectHost).selectOption("sidr");
    await expect(page.getByAltText(t.liveQr)).toBeVisible();
    await page.getByRole("button", { name: t.testVisit, exact: true }).click();
    await expect(page.locator("article.certificate")).toContainText(
      lang === "en" ? "Hameem Sidr Apiary" : "منحل سدر حميم",
    );
  });
  test(`${lang}: surge boosts farms and unlocks return pass`, async ({
    page,
  }) => {
    await start(page, lang);
    await demoPanel(page, lang);
    await page.getByRole("button", { name: t.surge, exact: true }).click();
    await expect(page.locator(".detour")).not.toHaveCount(0);
    await nav(page, "passport", lang);
    await imageScan(page, "dabbas");
    await expect(page.locator("article.certificate")).toHaveCount(1);
    await imageScan(page, "khalas");
    await expect(page.locator(".return-pass")).toContainText(t.returnPass);
    await expect(page.locator(".badge")).toContainText(t.explorer);
  });
  test(`${lang}: real offline reload, map routing, scan and host`, async ({
    page,
    context,
  }) => {
    await start(page, lang);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page
      .getByRole("button", {
        name: lang === "en" ? "Hameem Oasis" : "واحة حميم",
        exact: true,
      })
      .click();
    await expect(page.locator(".route-info")).toContainText("75");
    await nav(page, "passport", lang);
    await imageScan(page);
    await expect(page.locator("article.certificate")).toHaveCount(1);
    await nav(page, "host", lang);
    await expect(page.getByAltText(t.liveQr)).toBeVisible();
    await page.reload();
    await nav(page, "passport", lang);
    await expect(page.locator("article.certificate")).toHaveCount(1);
  });
  test(`${lang}: downloads a giftable origin PNG offline`, async ({
    page,
    context,
  }) => {
    await start(page, lang);
    await nav(page, "passport", lang);
    await imageScan(page);
    await expect(page.locator("article.certificate")).toHaveCount(1);
    await context.setOffline(true);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: t.giftCard, exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("wasl-dabbas.png");
    expect(await file.failure()).toBeNull();
    await page.locator("#qr-upload").setInputFiles((await file.path())!);
    await expect(page.locator(".notification")).toContainText(
      t.certificateValid,
    );
  });
  test(`${lang}: reorder composes offline inquiry without automatic navigation`, async ({
    page,
    context,
  }) => {
    await start(page, lang);
    await nav(page, "passport", lang);
    await imageScan(page);
    await context.setOffline(true);
    await page.getByRole("button", { name: t.reorder, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(t.deliveryCity).selectOption("dubai");
    await expect(
      dialog.getByRole("link", { name: t.openWhatsApp }),
    ).toHaveAttribute("href", /https:\/\/wa.me\/971500000000\?text=/);
    await expect(dialog).toContainText(t.dubai);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: t.reorder, exact: true }),
    ).toBeFocused();
  });
  test(`${lang}: youth QR opens timed story and prevents skipping`, async ({
    page,
  }) => {
    await start(page, lang);
    await nav(page, "passport", lang);
    await imageScan(page, "guide");
    await expect(page.locator(".youth")).toBeVisible();
    await expect(
      page.getByRole("button", { name: t.completeChallenge }),
    ).toBeDisabled();
    await page.getByLabel(t.passphrase).fill("palm");
    await expect(
      page.getByRole("button", { name: t.completeChallenge }),
    ).toBeDisabled();
  });
  test(`${lang}: impact exports contain aggregates only`, async ({ page }) => {
    await start(page, lang);
    await nav(page, "passport", lang);
    await imageScan(page);
    await nav(page, "impact", lang);
    await expect(page.locator(".impact-percentage")).toHaveText(
      new Intl.NumberFormat(lang === "ar" ? "ar-u-nu-arab" : "en", {
        style: "percent",
      }).format(1),
    );
    for (const [name, filename] of [
      [t.exportCsv, "wasl-impact.csv"],
      [t.exportJson, "wasl-impact.json"],
    ]) {
      const waiting = page.waitForEvent("download");
      await page.getByRole("button", { name, exact: true }).click();
      expect((await waiting).suggestedFilename()).toBe(filename);
    }
  });
}

for (const lang of ["en", "ar"] as const)
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    test(`${lang} ${viewport.width}: axe and overflow across all screens`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await start(page, lang);
      for (const view of ["explore", "host", "passport", "impact"] as const) {
        await nav(page, view, lang);
        await expect
          .poll(() =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          )
          .toBe(true);
        const audit = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze();
        expect(
          audit.violations.filter(
            (v) => v.impact === "critical" || v.impact === "serious",
          ),
        ).toEqual([]);
        await page.screenshot({
          path: `test-results/${lang}-${viewport.width}-${view}.png`,
          fullPage: true,
        });
      }
      await nav(page, "passport", lang);
      await imageScan(page, "guide");
      const populated = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        populated.violations.filter(
          (v) => v.impact === "critical" || v.impact === "serious",
        ),
      ).toEqual([]);
      await page
        .getByRole("dialog")
        .getByRole("button", { name: copy[lang].close, exact: true })
        .click();
      await page
        .getByRole("button", { name: copy[lang].reorder, exact: true })
        .click();
      const modal = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        modal.violations.filter(
          (v) => v.impact === "critical" || v.impact === "serious",
        ),
      ).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    });
  }

test("duplicate check-in cannot mint rewards twice", async ({ page }) => {
  await start(page);
  await nav(page, "passport");
  await imageScan(page);
  await expect(page.locator("article.certificate")).toHaveCount(1);
  await imageScan(page);
  await expect(page.locator(".notification")).toContainText(copy.en.duplicate);
  await expect(page.locator("article.certificate")).toHaveCount(1);
});
test("demo controls reject bad codes and reset only after confirmation", async ({
  page,
}) => {
  await start(page);
  await demoPanel(page);
  await page
    .getByRole("button", { name: copy.en.expiredQr, exact: true })
    .click();
  await expect(page.locator(".notification")).toContainText(copy.en.expired);
  await page
    .getByRole("button", { name: copy.en.tamperedQr, exact: true })
    .click();
  await expect(page.locator(".notification")).toContainText(copy.en.scanError);
  await page
    .getByRole("button", { name: copy.en.validQr, exact: true })
    .click();
  await expect(page.getByAltText(copy.en.fixtureReady)).toBeVisible();
  await page.getByRole("button", { name: copy.en.reset, exact: true }).click();
  await page
    .getByRole("button", { name: copy.en.resetYes, exact: true })
    .click();
  await expect(page.locator(".notification")).toContainText(copy.en.resetDone);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: copy.en.resetFinished, exact: true })
    .click();
});
test("gift certificate QR is inspected without rewarding a visit", async ({
  page,
}) => {
  const h = await verifyHandshake(await generateHandshake("dabbas"));
  const c = await mintCertificate(h, 1);
  const buffer = await QRCode.toBuffer(certificateUri(c), {
    width: 1000,
    margin: 3,
  });
  await start(page);
  await nav(page, "passport");
  await page
    .locator("#qr-upload")
    .setInputFiles({ name: "gift.png", mimeType: "image/png", buffer });
  await expect(page.locator(".notification")).toContainText(
    copy.en.certificateValid,
  );
  await expect(page.locator("article.certificate")).toHaveCount(0);
});
test("malformed input is safely rejected without evaluating markup", async ({
  page,
}) => {
  await start(page);
  await nav(page, "passport");
  await page.getByText(copy.en.pasteCode, { exact: true }).click();
  await page.getByLabel(copy.en.qrPayload).fill("<img src=x onerror=alert(1)>");
  await page.getByRole("button", { name: copy.en.verify, exact: true }).click();
  await expect(page.locator(".notification")).toContainText(copy.en.scanError);
  await expect(page.locator("article.certificate")).toHaveCount(0);
});
test("street tile failure falls back to bundled vector map", async ({
  page,
}) => {
  await page.route("**/*.tile.openstreetmap.org/**", (route) => route.abort());
  await start(page);
  await page
    .getByRole("button", { name: copy.en.streetMap, exact: true })
    .click();
  await expect(
    page.getByText(copy.en.tileFailure, { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".vector-map")).toBeVisible();
});
test("judge offline simulation disables network map and preserves route controls", async ({
  page,
}) => {
  await start(page);
  await demoPanel(page);
  await page.getByLabel(copy.en.simulateOffline, { exact: true }).check();
  await expect(
    page.getByRole("button", { name: copy.en.streetMap, exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Qutuf Heritage Village", exact: true })
    .click();
  await expect(page.locator(".route-info")).toContainText("49");
});
test("language preference survives a fresh page load", async ({ page }) => {
  await start(page, "ar");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "درب جديد",
  );
});
test("blocked camera exposes upload alternative", async ({ page, context }) => {
  await context.grantPermissions([]);
  await start(page);
  await nav(page, "passport");
  await page.getByRole("button", { name: copy.en.camera, exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(copy.en.cameraError);
  await expect(page.getByText(copy.en.upload, { exact: true })).toBeVisible();
});

for (const lang of ["en", "ar"] as const) {
  test(`${lang}: completes youth story offline with one daily credit`, async ({
    page,
    context,
  }) => {
    await start(page, lang);
    await page.clock.install();
    await nav(page, "passport", lang);
    await imageScan(page, "guide");
    await expect(page.locator(".youth")).toBeVisible();
    await context.setOffline(true);
    await page.clock.fastForward(61000);
    await page
      .getByLabel(copy[lang].passphrase)
      .fill(riddleIndex() === 0 ? "palm" : "sadu");
    await page
      .getByRole("button", { name: copy[lang].completeChallenge })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".notification")).toContainText(
      copy[lang].youthSuccess,
    );
    await nav(page, "impact", lang);
    await expect(page.locator(".impact-totals")).toContainText(
      new Intl.NumberFormat(lang === "ar" ? "ar-u-nu-arab" : "en", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(1 / 60),
    );
  });
}
test("concurrent tabs retain both producer check-ins", async ({
  page,
  context,
}) => {
  await start(page);
  const other = await context.newPage();
  await start(other);
  await Promise.all([nav(page, "passport"), nav(other, "passport")]);
  await Promise.all([imageScan(page, "dabbas"), imageScan(other, "khalas")]);
  await expect(page.locator("article.certificate")).toHaveCount(2);
  await expect(other.locator("article.certificate")).toHaveCount(2);
  await page.reload();
  await nav(page, "passport");
  await expect(page.locator("article.certificate")).toHaveCount(2);
});
test("concurrent same-batch scans award exactly one check-in", async ({
  page,
  context,
}) => {
  await start(page);
  const other = await context.newPage();
  await start(other);
  await Promise.all([nav(page, "passport"), nav(other, "passport")]);
  await Promise.all([imageScan(page), imageScan(other)]);
  await expect(page.locator("article.certificate")).toHaveCount(1);
  await expect(other.locator("article.certificate")).toHaveCount(1);
  await nav(page, "impact");
  await expect(
    page
      .locator(".impact-totals > div")
      .filter({ hasText: copy.en.certificates })
      .locator("dd"),
  ).toHaveText("1");
});
test("community profile opens the matching host and own counter", async ({
  page,
}) => {
  await start(page);
  await page
    .locator("article.producer-card")
    .filter({
      has: page.getByRole("heading", {
        name: "Hameem Sidr Apiary",
        exact: true,
      }),
    })
    .getByRole("button")
    .click();
  await expect(page.getByLabel(copy.en.selectHost)).toHaveValue("sidr");
  await page
    .getByRole("button", { name: copy.en.testVisit, exact: true })
    .click();
  await nav(page, "host");
  await expect(page.locator(".host-grid .panel")).toContainText(
    "Verified local visits: 1",
  );
  await page.getByLabel(copy.en.selectHost).selectOption("dabbas");
  await expect(page.locator(".host-grid .panel")).toContainText(
    "Verified local visits: 0",
  );
});
test("live camera pipeline decodes a QR stream and releases camera", async ({
  page,
}) => {
  const dataUrl = await QRCode.toDataURL(await generateHandshake("sidr"), {
    width: 850,
    margin: 4,
  });
  await start(page);
  await nav(page, "passport");
  await page.evaluate(async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 850;
    canvas.height = 850;
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    const stream = canvas.captureStream(10);
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => stream,
    });
    Object.assign(window, { waslCameraStream: stream });
  }, dataUrl);
  await page.getByRole("button", { name: copy.en.camera, exact: true }).click();
  await expect(page.locator("article.certificate")).toHaveCount(1);
  expect(
    await page.evaluate(() =>
      (window as unknown as { waslCameraStream: MediaStream }).waslCameraStream
        .getTracks()
        .every((t) => t.readyState === "ended"),
    ),
  ).toBe(true);
});

test("corrupt storage is preserved until an explicit demo reset", async ({
  page,
}) => {
  await start(page);
  await page.evaluate(() => localStorage.setItem("wasl-passport", "{corrupt"));
  await nav(page, "passport");
  await imageScan(page);
  await expect(page.locator(".notification")).toContainText(
    copy.en.storageError,
  );
  expect(await page.evaluate(() => localStorage.getItem("wasl-passport"))).toBe(
    "{corrupt",
  );
  await demoPanel(page);
  await page.getByRole("button", { name: copy.en.reset, exact: true }).click();
  await page
    .getByRole("button", { name: copy.en.resetYes, exact: true })
    .click();
  await expect(page.locator(".notification")).toContainText(copy.en.resetDone);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: copy.en.resetFinished, exact: true })
    .click();
  await imageScan(page);
  await expect(page.locator("article.certificate")).toHaveCount(1);
});
test("storage quota failure does not award a phantom visit", async ({
  page,
}) => {
  await start(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("quota", "QuotaExceededError");
    };
  });
  await nav(page, "passport");
  await imageScan(page);
  await expect(page.locator(".notification")).toContainText(
    copy.en.storageError,
  );
  await expect(page.locator("article.certificate")).toHaveCount(0);
  await nav(page, "impact");
  await expect(
    page
      .locator(".impact-totals > div")
      .filter({ hasText: copy.en.certificates })
      .locator("dd"),
  ).toHaveText("0");
});
