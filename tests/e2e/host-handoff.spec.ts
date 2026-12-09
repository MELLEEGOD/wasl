import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import jsQR from "jsqr";
import { copy, type Lang } from "../../src/lib/i18n";
import { verifyHandshake } from "../../src/lib/crypto-handshake";
import { producers } from "../../src/lib/data";

declare global {
  interface Window {
    releaseHostCodes: (() => Promise<void>)[];
    denyHostCode: boolean;
    releaseHostSave?: () => void;
  }
}
async function open(page: Page, lang: Lang = "en") {
  await page.clock.install({ time: new Date("2026-12-04T12:00:01Z") });
  await page.goto("/#/host/dabbas");
  if (lang === "ar") await page.locator(".language").click();
  await expect(page.locator(".host-qr")).toBeVisible();
}
async function decode(page: Page) {
  const pixels = await page.locator(".host-qr").evaluate(async (element) => {
    const image = element as HTMLImageElement;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return {
      data: Array.from(
        context.getImageData(0, 0, canvas.width, canvas.height).data,
      ),
      width: canvas.width,
      height: canvas.height,
    };
  });
  const code = jsQR(
    new Uint8ClampedArray(pixels.data),
    pixels.width,
    pixels.height,
  );
  expect(code).not.toBeNull();
  return code!.data;
}
async function audit(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

for (const lang of ["en", "ar"] as const)
  for (const width of [320, 1280])
    test(`${lang} ${width}: current display decodes, renews offline and supports a real demo handoff`, async ({
      page,
      context,
    }) => {
      const t = copy[lang];
      await page.setViewportSize({ width, height: 844 });
      await open(page, lang);
      const first = await decode(page);
      expect(
        (await verifyHandshake(first, await page.evaluate(() => Date.now())))
          .producerId,
      ).toBe("dabbas");
      await expect(
        page.locator(".terminal-banner").getByRole("status"),
      ).toHaveText(t.hostCodeReady);
      await expect(page.getByRole("timer")).toContainText(t.hostRefreshIn);
      const countdown = await page
        .getByRole("timer")
        .locator("strong")
        .innerText();
      expect(countdown).toMatch(lang === "ar" ? /^[٠-٩]+ث$/ : /^\d+s$/);
      const numeric = Number(
        countdown
          .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
          .replace(/[^0-9]/g, ""),
      );
      expect(numeric).toBeGreaterThanOrEqual(1);
      expect(numeric).toBeLessThanOrEqual(30);
      if (width === 320) {
        const qr = (await page.locator(".qr-panel").boundingBox())!;
        const profile = (await page.locator(".host-profile").boundingBox())!;
        expect(qr.y).toBeLessThan(profile.y);
      }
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
      await context.setOffline(true);
      const oldImage = await page.locator(".host-qr").getAttribute("src");
      await page.clock.fastForward(30000);
      await expect(page.locator(".host-qr")).not.toHaveAttribute(
        "src",
        oldImage!,
      );
      await expect(page.locator(".host-qr")).toBeVisible();
      const next = await decode(page);
      expect(next).not.toBe(first);
      await verifyHandshake(first, await page.evaluate(() => Date.now()));
      await verifyHandshake(next, await page.evaluate(() => Date.now()));
      await page.evaluate(() => document.fonts.ready);
      await audit(page);
      await page.screenshot({
        path: `test-results/host-ready-${lang}-${width}.png`,
        fullPage: true,
      });
      await page
        .getByRole("button", { name: t.testVisit, exact: true })
        .click();
      await expect(page).toHaveURL(/#\/passport$/);
      await expect(page.locator("article.certificate")).toHaveCount(1);
      expect(
        await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("wasl-passport")!).certificates[0]
              .producerId,
        ),
      ).toBe("dabbas");
    });

test("host changes hide the previous QR immediately and late generations cannot replace the selected code", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    const original = crypto.subtle.digest.bind(crypto.subtle);
    window.releaseHostCodes = [];
    crypto.subtle.digest = (algorithm, data) =>
      new Promise<ArrayBuffer>((resolve, reject) => {
        window.releaseHostCodes.push(async () => {
          try {
            resolve(await original(algorithm, data));
          } catch (error) {
            reject(error);
          }
        });
      });
  });
  await page.locator("#host-profile").selectOption("khalas");
  await expect(page.locator(".host-qr")).toHaveCount(0);
  await expect(page.locator(".terminal-banner").getByRole("status")).toHaveText(
    copy.en.hostCodePreparing,
  );
  await expect(
    page.getByRole("button", { name: copy.en.testVisit, exact: true }),
  ).toBeDisabled();
  await page.waitForFunction(() => window.releaseHostCodes.length === 1);
  await page.locator("#host-profile").selectOption("sadu");
  await page.waitForFunction(() => window.releaseHostCodes.length === 2);
  await page.evaluate(() => window.releaseHostCodes[1]());
  await expect(page.locator(".host-qr")).toBeVisible();
  expect(
    (
      await verifyHandshake(
        await decode(page),
        await page.evaluate(() => Date.now()),
      )
    ).producerId,
  ).toBe("sadu");
  const image = await page.locator(".host-qr").getAttribute("src");
  await page.evaluate(() => window.releaseHostCodes[0]());
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(page.locator(".host-qr")).toHaveAttribute("src", image!);
  await expect(page.locator(".host-qr-identity")).toHaveText(
    producers.find((producer) => producer.id === "sadu")!.name.en,
  );
  await page.locator("#host-profile").selectOption("dabbas");
  await page.waitForFunction(() => window.releaseHostCodes.length === 3);
  await page
    .getByRole("navigation")
    .getByRole("link", { name: copy.en.impact, exact: false })
    .click();
  await page.evaluate(() => window.releaseHostCodes[2]());
  await expect(page).toHaveURL(/#\/impact$/);
  await expect(page.locator(".host-qr")).toHaveCount(0);
});

for (const lang of ["en", "ar"] as const)
  test(`${lang}: renewal failure hides stale code and explicit retry recovers`, async ({
    page,
  }) => {
    const t = copy[lang];
    await page.setViewportSize({
      width: lang === "ar" ? 320 : 1280,
      height: 844,
    });
    await open(page, lang);
    await page.evaluate(() => {
      window.denyHostCode = true;
      const original = crypto.subtle.digest.bind(crypto.subtle);
      crypto.subtle.digest = (algorithm, data) =>
        window.denyHostCode
          ? Promise.reject(new Error("digest unavailable"))
          : original(algorithm, data);
    });
    await page.clock.fastForward(30000);
    await expect(
      page.locator(".terminal-banner").getByRole("status"),
    ).toHaveText(t.hostCodeUnavailable);
    await expect(page.locator(".host-qr")).toHaveCount(0);
    await expect(page.getByRole("timer")).toHaveCount(0);
    await expect(page.getByText(t.hostQrError, { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: t.testVisit, exact: true }),
    ).toBeDisabled();
    await page.evaluate(() => document.fonts.ready);
    await audit(page);
    await page.screenshot({
      path: `test-results/host-failed-${lang}.png`,
      fullPage: true,
    });
    await page.evaluate(() => {
      window.denyHostCode = false;
    });
    await page
      .getByRole("button", { name: t.hostQrRetry, exact: true })
      .click();
    await expect(page.locator(".host-qr-title")).toBeFocused();
    await expect(page.locator(".host-qr")).toBeVisible();
    await expect(
      page.locator(".terminal-banner").getByRole("status"),
    ).toHaveText(t.hostCodeReady);
    expect(
      (
        await verifyHandshake(
          await decode(page),
          await page.evaluate(() => Date.now()),
        )
      ).producerId,
    ).toBe("dabbas");
  });

test("returning after a clock jump replaces the old code without waiting for an interval", async ({
  page,
}) => {
  await open(page);
  const first = await decode(page);
  const firstImage = await page.locator(".host-qr").getAttribute("src");
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1000);
  await page.clock.setSystemTime(now + 91000);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.locator(".host-qr")).not.toHaveAttribute(
    "src",
    firstImage!,
  );
  const next = await decode(page);
  await verifyHandshake(next, await page.evaluate(() => Date.now()));
  await expect(
    verifyHandshake(first, await page.evaluate(() => Date.now())),
  ).rejects.toThrow("expired");
});

test("a demo visit locks repeat submissions and host selection until the accepted save finishes", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    void navigator.locks.request(
      "wasl-passport",
      () =>
        new Promise<void>((resolve) => {
          window.releaseHostSave = resolve;
        }),
    );
  });
  await page.waitForFunction(() => Boolean(window.releaseHostSave));
  await page
    .getByRole("button", { name: copy.en.testVisit, exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: copy.en.hostTesting, exact: true }),
  ).toBeDisabled();
  await expect(page.locator("#host-profile")).toBeDisabled();
  await page.evaluate(() => window.releaseHostSave!());
  await expect(page.locator("article.certificate")).toHaveCount(1);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("wasl-passport")!).events.length,
    ),
  ).toBe(1);
});
