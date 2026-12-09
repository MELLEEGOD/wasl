import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { copy, type Lang } from "../../src/lib/i18n";
import {
  generateHandshake,
  tamperHandshake,
} from "../../src/lib/crypto-handshake";

declare global {
  interface Window {
    denyPassportSave: boolean;
    releaseNoticeVerification?: () => void;
    noticeVerificationFinished?: boolean;
  }
}

async function open(page: Page, lang: Lang) {
  await page.goto("/#/passport");
  if (lang === "ar") await page.locator(".language").click();
}
async function submit(page: Page, lang: Lang, value: string) {
  const details = page.locator(".scanner details");
  if (!(await details.evaluate((element) => element.hasAttribute("open"))))
    await page.getByText(copy[lang].pasteCode, { exact: true }).click();
  await page.locator("#qr-text").fill(value);
  await page
    .getByRole("button", { name: copy[lang].verify, exact: true })
    .click();
  await expect(page.locator(".scanner-feedback")).not.toHaveText(
    copy[lang].scannerVerifying,
  );
}
async function scan(page: Page, lang: Lang, id = "dabbas") {
  await submit(
    page,
    lang,
    await generateHandshake(id, await page.evaluate(() => Date.now())),
  );
}
async function nav(
  page: Page,
  lang: Lang,
  view: "passport" | "impact" | "host",
) {
  await page
    .getByRole("navigation")
    .getByRole("link", { name: copy[lang][view], exact: false })
    .click();
}

for (const lang of ["en", "ar"] as const) {
  const t = copy[lang];
  for (const width of [320, 1280])
    test(`${lang} ${width}: relevant feedback, repeated announcements, history and keyboard dismissal`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.clock.install();
      await open(page, lang);
      const regions = page.locator(".notification-region");
      await expect(regions).toHaveCount(2);
      const polite = await regions.first().elementHandle();
      const urgent = await regions.last().elementHandle();
      await expect(regions.first()).toHaveAttribute("aria-live", "polite");
      await expect(regions.last()).toHaveAttribute("aria-live", "assertive");
      await scan(page, lang);
      const notice = page.locator(".notification");
      await expect(notice).toHaveAttribute("data-tone", "success");
      await expect(regions.first()).toContainText(t.success);
      await nav(page, lang, "passport");
      await expect(notice).toContainText(t.success);
      await page.clock.fastForward(120000);
      await expect(notice).toContainText(t.success);
      await nav(page, lang, "impact");
      await expect(notice).toHaveCount(0);
      await page.goBack();
      await expect(notice).toHaveCount(0);
      await scan(page, lang);
      await expect(notice).toHaveAttribute("data-tone", "info");
      await expect(notice).toContainText(t.duplicate);
      await submit(page, lang, "not a Wasl QR");
      await expect(notice).toHaveAttribute("data-tone", "error");
      await expect(regions.last()).toContainText(t.scanError);
      await expect(
        page.getByRole("button", { name: t.verify, exact: true }),
      ).toBeFocused();
      const noticeBounds = (await notice.boundingBox())!;
      expect(noticeBounds.y).toBeGreaterThanOrEqual(0);
      expect(noticeBounds.y + noticeBounds.height).toBeLessThanOrEqual(800);
      const oldMessage = await notice.locator(":scope > span").elementHandle();
      await submit(page, lang, "not a Wasl QR");
      expect(await oldMessage!.evaluate((element) => element.isConnected)).toBe(
        false,
      );
      await expect(notice).toContainText(t.scanError);
      expect(await polite!.evaluate((element) => element.isConnected)).toBe(
        true,
      );
      expect(await urgent!.evaluate((element) => element.isConnected)).toBe(
        true,
      );
      await page.evaluate(() => document.fonts.ready);
      if (width === 320)
        await notice.evaluate((element) => {
          (element as HTMLElement).style.fontSize = "28px";
        });
      await notice.scrollIntoViewIfNeeded();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const dismiss = notice.getByRole("button", { name: t.dismissMessage });
      const box = (await dismiss.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      await page.screenshot({
        path: `test-results/notification-error-${lang}-${width}.png`,
      });
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        axe.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        ),
      ).toEqual([]);
      await dismiss.focus();
      await page.keyboard.press("Enter");
      await expect(notice).toHaveCount(0);
      await expect(page.locator("#main")).toBeFocused();
      await expect(regions).toHaveCount(2);
    });

  test(`${lang}: save failure survives navigation and unrelated results until a successful retry`, async ({
    page,
  }) => {
    await page.setViewportSize(
      lang === "ar"
        ? { width: 390, height: 844 }
        : { width: 1280, height: 800 },
    );
    await page.addInitScript(() => {
      window.denyPassportSave = true;
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "wasl-passport" && window.denyPassportSave)
          throw new DOMException("quota", "QuotaExceededError");
        return original.call(this, key, value);
      };
    });
    await open(page, lang);
    await scan(page, lang);
    const notice = page.locator(".notification");
    await expect(notice).toContainText(t.storageError);
    await expect(page.locator("article.certificate")).toHaveCount(0);
    await nav(page, lang, "impact");
    await expect(notice).toContainText(t.storageError);
    await page.locator(".language").click();
    const other = lang === "en" ? "ar" : "en";
    await expect(notice).toContainText(copy[other].storageError);
    await page.locator(".language").click();
    await page.goBack();
    await submit(page, lang, "invalid code");
    await expect(notice).toContainText(t.storageError);
    await expect(notice).toContainText(t.scanError);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: `test-results/notification-save-warning-${lang}.png`,
    });
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      audit.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      ),
    ).toEqual([]);
    await nav(page, lang, "impact");
    await expect(notice).toContainText(t.storageError);
    await expect(notice).not.toContainText(t.scanError);
    await page.goBack();
    await page.evaluate(() => {
      window.denyPassportSave = false;
    });
    await scan(page, lang);
    await expect(notice).toContainText(t.success);
    await expect(notice).toHaveAttribute("data-tone", "success");
    await expect(page.locator("article.certificate")).toHaveCount(1);
    await page.evaluate(() => {
      window.denyPassportSave = true;
    });
    await scan(page, lang, "khalas");
    await expect(notice).toContainText(t.storageError);
    await notice.getByRole("button", { name: t.dismissMessage }).click();
    await expect(notice).toHaveCount(0);
    await expect(page.locator("#main")).toBeFocused();
    await expect(page.locator("article.certificate")).toHaveCount(1);
  });
}

test("an invalid result finishing after navigation cannot announce on another screen", async ({
  page,
}) => {
  await open(page, "en");
  await page.evaluate(() => {
    const original = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = (algorithm, data) =>
      new Promise<ArrayBuffer>((resolve, reject) => {
        window.releaseNoticeVerification = () => {
          void original(algorithm, data).then((result) => {
            window.noticeVerificationFinished = true;
            resolve(result);
          }, reject);
        };
      });
  });
  await page.getByText(copy.en.pasteCode, { exact: true }).click();
  await page
    .locator("#qr-text")
    .fill(await tamperHandshake(await generateHandshake("dabbas")));
  await page.getByRole("button", { name: copy.en.verify, exact: true }).click();
  await page.waitForFunction(() => Boolean(window.releaseNoticeVerification));
  await nav(page, "en", "impact");
  await page.evaluate(() => window.releaseNoticeVerification!());
  await page.waitForFunction(() => window.noticeVerificationFinished);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(page.locator(".notification")).toHaveCount(0);
  await page.goBack();
  await expect(page.locator(".notification")).toHaveCount(0);
});
