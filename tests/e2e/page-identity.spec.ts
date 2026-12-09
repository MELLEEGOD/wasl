import { test, expect } from "@playwright/test";
import { copy, type Lang } from "../../src/lib/i18n";
import { producers } from "../../src/lib/data";

for (const lang of ["en", "ar"] as Lang[])
  for (const width of [390, 1280])
    test(`${lang} ${width}: each screen has one page heading and synchronized private-safe metadata`, async ({
      page,
      context,
    }) => {
      const t = copy[lang];
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      if (lang === "ar")
        await page.getByRole("button", { name: "عربي", exact: false }).click();
      const headings = {
        explore: t.heroTitle,
        passport: t.passport,
        host: t.hostTitle,
        impact: t.impactTitle,
      };
      const descriptions = {
        explore: t.metaExplore,
        passport: t.metaPassport,
        host: `${producers[0].name[lang]} — ${t.metaHost}`,
        impact: t.metaImpact,
      };
      for (const view of ["explore", "passport", "host", "impact"] as const) {
        await page
          .getByRole("navigation")
          .getByRole("link", { name: t[view], exact: true })
          .click();
        await expect(page.locator("main h1")).toHaveCount(1);
        await expect(page.locator("main h1")).toHaveText(headings[view]);
        await expect(page).toHaveTitle(
          `${view === "host" ? producers[0].name[lang] : t[view]} · ${t.siteTitle}`,
        );
        for (const selector of [
          'meta[name="description"]',
          'meta[property="og:description"]',
          'meta[name="twitter:description"]',
        ]) {
          await expect(page.locator(selector)).toHaveCount(1);
          await expect(page.locator(selector)).toHaveAttribute(
            "content",
            descriptions[view],
          );
        }
        const title = await page.title();
        for (const selector of [
          'meta[property="og:title"]',
          'meta[name="twitter:title"]',
        ]) {
          await expect(page.locator(selector)).toHaveCount(1);
          await expect(page.locator(selector)).toHaveAttribute(
            "content",
            title,
          );
        }
        await expect(
          page.locator('meta[property="og:locale"]'),
        ).toHaveAttribute("content", lang === "ar" ? "ar_AE" : "en_US");
        await expect(
          page.locator('meta[property="og:locale:alternate"]'),
        ).toHaveAttribute("content", lang === "ar" ? "en_US" : "ar_AE");
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
      await page.goBack();
      await expect(page.locator("main h1")).toHaveText(t.hostTitle);
      await page.locator("#host-profile").selectOption("sadu");
      const sadu = producers.find((producer) => producer.id === "sadu")!;
      await expect(page).toHaveTitle(`${sadu.name[lang]} · ${t.siteTitle}`);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        "content",
        `${sadu.name[lang]} — ${t.metaHost}`,
      );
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
      await page.reload();
      await expect(page.locator("main h1")).toHaveText(t.hostTitle);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        "content",
        `${sadu.name[lang]} — ${t.metaHost}`,
      );
      const manifest = await page.evaluate(async () =>
        (await fetch("/manifest.webmanifest")).json(),
      );
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
        "content",
        manifest.theme_color,
      );
      expect(
        await page.evaluate(async () => (await fetch("/icon.svg")).ok),
      ).toBe(true);
      await page.screenshot({
        path: `test-results/page-identity-${lang}-${width}-host.png`,
        fullPage: true,
      });
    });

test("HTML provides truthful metadata and icons before JavaScript runs", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
  });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page).toHaveTitle("Wasl · Explore Al Dhafra");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    copy.en.metaExplore,
  );
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    "content",
    copy.en.metaExplore,
  );
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary",
  );
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    "href",
    "/icon.svg",
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    "/icon-192.png",
  );
  await context.close();
});
