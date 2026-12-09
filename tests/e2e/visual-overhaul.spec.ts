import { test, expect } from "@playwright/test";
import { copy, type Lang } from "../../src/lib/i18n";
import { zoneNames } from "../../src/lib/data";
import { zones } from "../../src/lib/schemas";

for (const lang of ["en", "ar"] as Lang[])
  for (const width of [390, 1280]) {
    test(`${lang} ${width}: observatory navigation, unclipped labels and offline typography`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
      await page.goto("/");
      await page.getByRole("heading", { level: 1 }).waitFor();
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        await document.fonts.ready;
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
      await page.evaluate(() => document.fonts.ready);
      const coords = page.getByTestId("hero-coordinates");
      await expect(coords).toHaveText("23.14° N · 53.79° E");
      expect(
        await coords.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const text = range.getBoundingClientRect();
          const frame = element
            .closest(".observatory")!
            .getBoundingClientRect();
          return (
            text.width > 0 &&
            text.left >= frame.left &&
            text.right <= frame.right &&
            text.top >= frame.top &&
            text.bottom <= frame.bottom &&
            element.scrollWidth <= element.clientWidth
          );
        }),
      ).toBe(true);
      for (const family of [
        "Fraunces",
        "Plus Jakarta Sans",
        "IBM Plex Sans Arabic",
        "Amiri",
        "JetBrains Mono",
      ]) {
        expect(
          await page.evaluate(async (font) => {
            const text = ["Amiri", "IBM Plex Sans Arabic"].includes(font)
              ? "مرحبا"
              : "Liwa";
            const faces = await document.fonts.load(`14px "${font}"`, text);
            return (
              faces.length > 0 && document.fonts.check(`14px "${font}"`, text)
            );
          }, family),
        ).toBe(true);
      }

      await page
        .getByRole("button", { name: copy[lang].previewBoost, exact: true })
        .click();
      for (const zone of zones) {
        const node = page.getByTestId(`hero-zone-${zone}`);
        if (zone !== "moreeb") await expect(node).toHaveClass(/is-boosted/);
        await node.focus();
        await page.keyboard.press(zone === "qutuf" ? "Space" : "Enter");
        await expect(page.locator(".oasis-section")).toHaveAttribute(
          "data-selected-zone",
          zone,
        );
        await expect(
          page
            .locator(".zone-tabs")
            .getByRole("button", { name: zoneNames[zone][lang], exact: true }),
        ).toHaveAttribute("aria-pressed", "true");
        await expect
          .poll(() =>
            page
              .locator("#oasis-map")
              .evaluate((e) => Math.abs(e.getBoundingClientRect().top) < 2),
          )
          .toBe(true);
      }
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      await page.screenshot({
        path: `test-results/redesign-${lang}-${width}-hero.png`,
        fullPage: false,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await context.setOffline(true);
      await page.reload();
      await page.getByRole("heading", { level: 1 }).waitFor();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await document.fonts.load('14px "IBM Plex Sans Arabic"', "مرحبا");
      });
      expect(
        await page.evaluate(
          () =>
            document.fonts.check('14px "Plus Jakarta Sans"') &&
            document.fonts.check('14px "IBM Plex Sans Arabic"', "مرحبا"),
        ),
      ).toBe(true);
      await page
        .locator("nav")
        .getByRole("link", { name: copy[lang].host, exact: false })
        .click();
      await expect(page.locator(".segmented-ring circle")).toHaveCount(30);
      await expect(page.getByAltText(copy[lang].liveQr)).toBeVisible();
      expect(
        await page.locator(".qr-orbit").evaluate((element) => {
          const orbit = element.getBoundingClientRect();
          const qr = element.querySelector("img")!.getBoundingClientRect();
          return (
            Math.hypot(qr.width / 2 + 7, qr.height / 2 + 7) <
            (orbit.width * 193.5) / 400
          );
        }),
      ).toBe(true);
      await page.screenshot({
        path: `test-results/redesign-${lang}-${width}-terminal.png`,
        fullPage: true,
      });
    });
  }

test("hero destination highlights the online map without recreating it", async ({
  page,
}) => {
  await page.route("**/*.tile.openstreetmap.org/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
        "base64",
      ),
    }),
  );
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page
    .getByRole("button", { name: copy.en.streetMap, exact: true })
    .click();
  await expect(page.locator(".leaflet-map")).toBeVisible();
  await page
    .locator(".leaflet-tile-pane")
    .evaluate((e) => e.setAttribute("data-preserved", "true"));
  await page.getByTestId("hero-zone-hameem").click();
  await expect(page.locator(".oasis-section")).toHaveAttribute(
    "data-selected-zone",
    "hameem",
  );
  await expect(
    page.locator('.leaflet-overlay-pane path[stroke-width="4"]'),
  ).toHaveCount(1);
  await expect(page.locator(".route-info")).toContainText("75");
  await expect(page.locator(".leaflet-tile-pane")).toHaveAttribute(
    "data-preserved",
    "true",
  );
  await expect(page.locator(".leaflet-map")).toBeVisible();
});
