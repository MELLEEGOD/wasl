import { test, expect, type Page } from "@playwright/test";
import { copy, type Lang } from "../../src/lib/i18n";
import { generateHandshake } from "../../src/lib/crypto-handshake";

async function visit(page: Page, lang: Lang = "en") {
  await page.goto("/#/passport");
  if (lang === "ar")
    await page.getByRole("button", { name: "عربي", exact: false }).click();
  await page.getByText(copy[lang].pasteCode, { exact: true }).click();
  await page.locator("#qr-text").fill(await generateHandshake("dabbas"));
  await page
    .getByRole("button", { name: copy[lang].verify, exact: true })
    .click();
  await expect(page.locator("article.certificate")).toHaveCount(1);
}

for (const lang of ["en", "ar"] as const)
  test(`${lang}: prepare, close and retry native sharing with a fresh click`, async ({
    page,
  }) => {
    const t = copy[lang];
    await page.setViewportSize({
      width: lang === "en" ? 390 : 1280,
      height: 844,
    });
    await page.addInitScript(() => {
      const state = window as typeof window & {
        shareCalls: { active: boolean; size: number; type: string }[];
        shareOutcome: string;
      };
      state.shareCalls = [];
      state.shareOutcome = "abort";
      Object.defineProperty(navigator, "canShare", { value: () => true });
      Object.defineProperty(navigator, "share", {
        value: async (data: ShareData) => {
          state.shareCalls.push({
            active: navigator.userActivation.isActive,
            size: data.files![0].size,
            type: data.files![0].type,
          });
          if (state.shareOutcome === "abort")
            throw new DOMException("closed", "AbortError");
        },
      });
    });
    await visit(page, lang);
    await page
      .getByRole("button", { name: t.prepareShare, exact: true })
      .click();
    const feedback = page.locator(".card-feedback");
    await expect(feedback).toHaveText(t.cardReady);
    expect(
      await page.evaluate(
        () =>
          (window as typeof window & { shareCalls: unknown[] }).shareCalls
            .length,
      ),
    ).toBe(0);
    await page
      .locator("article.certificate")
      .screenshot({ path: `test-results/card-share-ready-${lang}.png` });
    await page.getByRole("button", { name: t.share, exact: true }).click();
    await expect(feedback).toHaveText(t.cardNotShared);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await page.evaluate(() => {
      (window as typeof window & { shareOutcome: string }).shareOutcome =
        "success";
    });
    await page.getByRole("button", { name: t.share, exact: true }).click();
    await expect(feedback).toHaveText(t.cardShared);
    const calls = await page.evaluate(
      () =>
        (
          window as typeof window & {
            shareCalls: { active: boolean; size: number; type: string }[];
          }
        ).shareCalls,
    );
    expect(calls).toHaveLength(2);
    expect(
      calls.every(
        (call) => call.active && call.size > 0 && call.type === "image/png",
      ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });

test("unsupported native sharing downloads the prepared card with honest feedback", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: () => false });
    Object.defineProperty(navigator, "share", { value: async () => {} });
  });
  await visit(page);
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: copy.en.prepareShare, exact: true })
    .click();
  const card = await downloaded;
  expect(card.suggestedFilename()).toBe("wasl-dabbas.png");
  expect(await card.failure()).toBeNull();
  await expect(page.locator(".card-feedback")).toHaveText(
    copy.en.cardShareFallback,
  );
});

test("native sharing denial keeps the card available for download", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: () => true });
    Object.defineProperty(navigator, "share", {
      value: async () => {
        throw new DOMException("denied", "NotAllowedError");
      },
    });
  });
  await visit(page);
  await page
    .getByRole("button", { name: copy.en.prepareShare, exact: true })
    .click();
  await expect(page.locator(".card-feedback")).toHaveText(copy.en.cardReady);
  await page.getByRole("button", { name: copy.en.share, exact: true }).click();
  await expect(
    page.locator("article.certificate").getByRole("alert"),
  ).toHaveText(copy.en.downloadError);
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: copy.en.giftCard, exact: true })
    .click();
  expect(await (await downloaded).failure()).toBeNull();
  await expect(page.locator(".card-feedback")).toHaveText(
    copy.en.cardDownloaded,
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a generation failure is local and a successful retry clears it", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    let fail = true;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (fail) {
        fail = false;
        callback(null);
      } else original.call(this, callback, type, quality);
    };
  });
  await visit(page);
  const download = page.getByRole("button", {
    name: copy.en.giftCard,
    exact: true,
  });
  await download.click();
  await expect(
    page.locator("article.certificate").getByRole("alert"),
  ).toHaveText(copy.en.downloadError);
  const downloaded = page.waitForEvent("download");
  await download.click();
  expect(await (await downloaded).failure()).toBeNull();
  await expect(page.locator(".card-feedback")).toHaveText(
    copy.en.cardDownloaded,
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
});

for (const exit of ["navigate", "language"] as const)
  test(`${exit}: pending generation locks export actions and cannot download after leaving its context`, async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const state = window as typeof window & {
        releaseCard?: () => void;
        cardDraws: number;
      };
      state.cardDraws = 0;
      const original = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        state.cardDraws++;
        original.call(
          this,
          (blob) => {
            state.releaseCard = () => callback(blob);
          },
          type,
          quality,
        );
      };
    });
    await visit(page);
    const downloads: string[] = [];
    page.on("download", (download) =>
      downloads.push(download.suggestedFilename()),
    );
    await page
      .getByRole("button", { name: copy.en.giftCard, exact: true })
      .click();
    await expect(page.locator(".card-feedback")).toHaveText(
      copy.en.cardPreparing,
    );
    await expect(
      page.getByRole("button", { name: copy.en.giftCard, exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: copy.en.prepareShare, exact: true }),
    ).toBeDisabled();
    await page.waitForFunction(() =>
      Boolean(
        (window as typeof window & { releaseCard?: () => void }).releaseCard,
      ),
    );
    expect(
      await page.evaluate(
        () => (window as typeof window & { cardDraws: number }).cardDraws,
      ),
    ).toBe(1);
    if (exit === "navigate")
      await page
        .getByRole("navigation")
        .getByRole("link", { name: copy.en.explore, exact: true })
        .click();
    else await page.getByRole("button", { name: "عربي", exact: false }).click();
    await page.evaluate(async () => {
      (window as typeof window & { releaseCard: () => void }).releaseCard();
      await new Promise(requestAnimationFrame);
    });
    expect(downloads).toEqual([]);
    if (exit === "language") {
      await expect(
        page.getByRole("button", { name: copy.ar.giftCard, exact: true }),
      ).toBeEnabled();
      await expect(page.locator(".card-feedback")).toBeEmpty();
    }
  });
