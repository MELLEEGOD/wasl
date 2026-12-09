import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { copy, type Lang } from "../../src/lib/i18n";
import { generateHandshake } from "../../src/lib/crypto-handshake";

declare global {
  interface Window {
    denyResetWrite: boolean;
    releaseResetDigest?: () => Promise<void>;
    releaseResetLock?: () => void;
    resetWrites: number;
    resetCameraTrack: MediaStreamTrack;
  }
}
async function open(page: Page, lang: Lang = "en") {
  await page.goto("/#/passport");
  if (lang === "ar") await page.locator(".language").click();
}
async function checkin(page: Page, lang: Lang = "en", id = "dabbas") {
  const details = page.locator(".scanner details");
  if (!(await details.evaluate((e) => e.hasAttribute("open"))))
    await page.getByText(copy[lang].pasteCode, { exact: true }).click();
  await page
    .locator("#qr-text")
    .fill(await generateHandshake(id, await page.evaluate(() => Date.now())));
  await page
    .getByRole("button", { name: copy[lang].verify, exact: true })
    .click();
}
async function controls(page: Page, lang: Lang = "en") {
  const details = page.locator(".demo-panel");
  if (!(await details.evaluate((e) => e.hasAttribute("open"))))
    await page.getByText(copy[lang].demoPanel, { exact: true }).click();
}
async function confirm(page: Page, lang: Lang = "en") {
  await controls(page, lang);
  await page
    .getByRole("button", { name: copy[lang].reset, exact: true })
    .click();
  return page.getByRole("dialog");
}
async function raw(page: Page) {
  return page.evaluate(() => localStorage.getItem("wasl-passport"));
}
async function expectEmpty(page: Page) {
  expect(JSON.parse((await raw(page))!)).toEqual({
    certificates: [],
    events: [],
    challenges: [],
  });
}
async function holdDigest(page: Page) {
  await page.evaluate(() => {
    const original = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = (algorithm, data) =>
      new Promise<ArrayBuffer>((resolve, reject) => {
        window.releaseResetDigest = async () => {
          crypto.subtle.digest = original;
          try {
            resolve(await original(algorithm, data));
          } catch (error) {
            reject(error);
          }
        };
      });
  });
}

for (const lang of ["en", "ar"] as const)
  for (const width of [320, 1280])
    test(`${lang} ${width}: reset has a safe default, explicit scope, cancellation and a focused receipt`, async ({
      page,
      context,
    }) => {
      const t = copy[lang];
      await page.setViewportSize({ width, height: 844 });
      await open(page, lang);
      await checkin(page, lang);
      await expect(page.locator("article.certificate")).toHaveCount(1);
      const before = await raw(page);
      await controls(page, lang);
      await page.getByRole("button", { name: t.surge, exact: true }).click();
      await page.getByLabel(t.simulateOffline, { exact: true }).check();
      let dialog = await confirm(page, lang);
      await expect(
        dialog.getByRole("button", { name: t.close, exact: true }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(dialog).toHaveCount(0);
      expect(await raw(page)).toBe(before);
      await expect(
        page.getByRole("button", { name: t.reset, exact: true }),
      ).toBeFocused();
      dialog = await confirm(page, lang);
      await dialog
        .getByRole("button", { name: t.resetNo, exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      expect(await raw(page)).toBe(before);
      dialog = await confirm(page, lang);
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      expect(await raw(page)).toBe(before);
      dialog = await confirm(page, lang);
      await expect(
        dialog.getByText(t.resetCertificates, { exact: true }),
      ).toBeVisible();
      await expect(
        dialog.getByText(t.resetHistory, { exact: true }),
      ).toBeVisible();
      await expect(
        dialog.getByText(t.resetWarning, { exact: true }),
      ).toBeVisible();
      await page.locator(".language").evaluate((element) => element.focus());
      await expect(
        dialog.getByRole("button", { name: t.close, exact: true }),
      ).toBeFocused();
      await page.evaluate(() => document.fonts.ready);
      if (width === 320)
        await page.screenshot({
          path: `test-results/reset-confirm-normal-${lang}-320.png`,
        });
      if (width === 320)
        await dialog.evaluate((element) => {
          for (const text of element.querySelectorAll<HTMLElement>(
            "h2,p,li,button",
          ))
            text.style.fontSize = `${parseFloat(getComputedStyle(text).fontSize) * 2}px`;
        });
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        audit.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        ),
      ).toEqual([]);
      expect(
        await dialog.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      expect(
        await dialog
          .locator(".modal-body")
          .evaluate((element) => element.scrollWidth <= element.clientWidth),
      ).toBe(true);
      await page.screenshot({
        path: `test-results/reset-confirm-${lang}-${width}.png`,
      });
      await dialog
        .getByRole("button", { name: t.resetYes, exact: true })
        .click();
      await expect(dialog).toHaveAccessibleName(t.resetDone);
      await expect(dialog.getByRole("status")).toHaveText(t.resetCompleted);
      await expect(
        dialog.getByRole("button", { name: t.resetFinished, exact: true }),
      ).toBeFocused();
      await expectEmpty(page);
      if (lang === "en" && width === 1280)
        await page.screenshot({
          path: "test-results/reset-complete-en-desktop.png",
        });
      await dialog
        .getByRole("button", { name: t.resetFinished, exact: true })
        .click();
      await expect(
        page.getByRole("button", { name: t.reset, exact: true }),
      ).toBeFocused();
      await expect(
        page.getByLabel(t.simulateOffline, { exact: true }),
      ).not.toBeChecked();
      expect(await page.evaluate(() => localStorage.getItem("wasl-lang"))).toBe(
        lang,
      );
      await expect(page.locator("article.certificate")).toHaveCount(0);
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await context.setOffline(true);
      await page.reload();
      await expect(
        page.getByRole("heading", { level: 1, name: t.passport }),
      ).toBeVisible();
      await expectEmpty(page);
    });

for (const lang of ["en", "ar"] as const)
  test(`${lang}: a failed reset preserves stored data and offers local retry and cancellation`, async ({
    page,
  }) => {
    const t = copy[lang];
    await page.setViewportSize(
      lang === "ar"
        ? { width: 320, height: 480 }
        : { width: 1280, height: 800 },
    );
    await open(page, lang);
    await checkin(page, lang);
    await expect(page.locator("article.certificate")).toHaveCount(1);
    const before = await raw(page);
    await page.evaluate(() => {
      window.denyResetWrite = true;
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (
          key === "wasl-passport" &&
          window.denyResetWrite &&
          JSON.parse(value).certificates.length === 0
        )
          throw new DOMException("quota", "QuotaExceededError");
        original.call(this, key, value);
      };
    });
    let dialog = await confirm(page, lang);
    await dialog.getByRole("button", { name: t.resetYes, exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText(t.resetError);
    await expect(dialog.getByRole("alert")).toBeFocused();
    await expect(dialog.getByRole("alert")).toBeInViewport({ ratio: 1 });
    expect(await raw(page)).toBe(before);
    await dialog.getByRole("button", { name: t.resetNo, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: t.reset, exact: true }),
    ).toBeFocused();
    dialog = await confirm(page, lang);
    await page.evaluate(() => {
      window.denyResetWrite = false;
    });
    await dialog.getByRole("button", { name: t.resetYes, exact: true }).click();
    await expect(dialog).toHaveAccessibleName(t.resetDone);
    await expectEmpty(page);
  });

test("reset waits for an accepted scan, cancels its presentation and leaves no late youth credit", async ({
  page,
}) => {
  await open(page);
  await checkin(page);
  await expect(page.locator("article.certificate")).toHaveCount(1);
  const before = await raw(page);
  await holdDigest(page);
  await checkin(page, "en", "guide");
  await page.waitForFunction(() => Boolean(window.releaseResetDigest));
  const dialog = await confirm(page);
  await dialog
    .getByRole("button", { name: copy.en.resetYes, exact: true })
    .click();
  await expect(dialog.getByRole("status")).toHaveText(copy.en.resetPending);
  await expect(
    dialog.getByRole("button", { name: copy.en.close, exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  expect(await raw(page)).toBe(before);
  await page.evaluate(() => window.releaseResetDigest!());
  await expect(dialog).toHaveAccessibleName(copy.en.resetDone);
  await expectEmpty(page);
  await expect(page.locator(".youth")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page).toHaveURL(/#\/passport$/);
});

test("repeated confirmation queues exactly one reset while another tab owns storage", async ({
  page,
}) => {
  await open(page);
  await checkin(page);
  await expect(page.locator("article.certificate")).toHaveCount(1);
  await page.evaluate(() => {
    window.resetWrites = 0;
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        key === "wasl-passport" &&
        JSON.parse(value).certificates.length === 0
      )
        window.resetWrites++;
      original.call(this, key, value);
    };
    void navigator.locks.request(
      "wasl-passport",
      () =>
        new Promise<void>((resolve) => {
          window.releaseResetLock = resolve;
        }),
    );
  });
  await page.waitForFunction(() => Boolean(window.releaseResetLock));
  const dialog = await confirm(page);
  await dialog
    .getByRole("button", { name: copy.en.resetYes, exact: true })
    .evaluate((element) => {
      (element as HTMLButtonElement).click();
      (element as HTMLButtonElement).click();
    });
  await expect(dialog.getByRole("status")).toHaveText(copy.en.resetPending);
  expect(await page.evaluate(() => window.resetWrites)).toBe(0);
  await expect(
    dialog.getByRole("button", { name: copy.en.resetNo, exact: true }),
  ).toBeDisabled();
  await page.evaluate(() => window.releaseResetLock!());
  await expect(dialog).toHaveAccessibleName(copy.en.resetDone);
  expect(await page.evaluate(() => window.resetWrites)).toBe(1);
  await expectEmpty(page);
});

test("a pre-reset demo generation cannot publish its QR after reset", async ({
  page,
}) => {
  await open(page);
  await controls(page);
  await holdDigest(page);
  await page
    .getByRole("button", { name: copy.en.validQr, exact: true })
    .click();
  await page.waitForFunction(() => Boolean(window.releaseResetDigest));
  const dialog = await confirm(page);
  await dialog
    .getByRole("button", { name: copy.en.resetYes, exact: true })
    .click();
  await expect(dialog).toHaveAccessibleName(copy.en.resetDone);
  await page.evaluate(() => window.releaseResetDigest!());
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(page.locator(".demo-qr")).toHaveCount(0);
  await expectEmpty(page);
});

test("confirmed reset stops a running camera and leaves the new scanner idle", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 200;
      canvas.getContext("2d")!.fillRect(0, 0, 200, 200);
      const stream = canvas.captureStream(5);
      window.resetCameraTrack = stream.getVideoTracks()[0];
      return stream;
    };
  });
  await open(page);
  await page.getByRole("button", { name: copy.en.camera, exact: true }).click();
  await expect(
    page.getByRole("button", { name: copy.en.stopCamera, exact: true }),
  ).toBeVisible();
  const dialog = await confirm(page);
  await dialog
    .getByRole("button", { name: copy.en.resetYes, exact: true })
    .click();
  await expect(dialog).toHaveAccessibleName(copy.en.resetDone);
  expect(await page.evaluate(() => window.resetCameraTrack.readyState)).toBe(
    "ended",
  );
  await dialog
    .getByRole("button", { name: copy.en.resetFinished, exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: copy.en.camera, exact: true }),
  ).toBeEnabled();
  expect(
    await page
      .locator(".scanner video")
      .evaluate((element) => (element as HTMLVideoElement).srcObject),
  ).toBeNull();
});
