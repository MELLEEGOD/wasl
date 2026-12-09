import { test, expect } from "@playwright/test";
import { copy } from "../../src/lib/i18n";

for (const lang of ["en", "ar"] as const)
  for (const width of [390, 1280])
    test(`${lang} ${width}: linked journeys retain their screen, history and focus`, async ({
      page,
      context,
    }) => {
      const t = copy[lang];
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      if (lang === "ar")
        await page.getByRole("button", { name: "عربي", exact: false }).click();
      const navigation = page.getByRole("navigation");
      const passport = navigation.getByRole("link", { name: t.passport });
      await expect(passport).toHaveAttribute("href", "#/passport");

      // Exercise the action far below the fold, where stale scroll hid the new screen.
      await page.locator(".producer-card").nth(2).getByRole("button").click();
      await expect(page).toHaveURL(/#\/host\/sadu$/);
      await expect(page.locator("#host-profile")).toHaveValue("sadu");
      await expect(page.locator("#main")).toBeFocused();
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
      await expect(page).toHaveTitle(/ · /);
      await page.reload();
      await expect(page.locator("#host-profile")).toHaveValue("sadu");
      await page.locator("#host-profile").focus();
      await page.locator("#host-profile").selectOption("khalas");
      await expect(page).toHaveURL(/#\/host\/khalas$/);
      await expect(page.locator("#host-profile")).toBeFocused();
      await page.goBack();
      await expect(page.locator("#host-profile")).toHaveValue("sadu");

      await passport.click();
      await expect(page).toHaveURL(/#\/passport$/);
      await expect(passport).toHaveAttribute("aria-current", "page");
      await expect(page.locator("#main")).toBeFocused();
      await page.locator(".skip-link").focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/#\/passport$/);
      await expect(page.locator("#main")).toBeFocused();
      await page.goBack();
      await expect(page.locator("#host-profile")).toHaveValue("sadu");
      await page.goForward();
      await expect(passport).toHaveAttribute("aria-current", "page");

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
      await expect(passport).toHaveAttribute("aria-current", "page");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `test-results/navigation-${lang}-${width}.png`,
        fullPage: true,
      });
    });

test("direct host links and malformed destinations resolve safely", async ({
  page,
}) => {
  await page.goto("/#/host/sadu");
  await expect(page.locator("#host-profile")).toHaveValue("sadu");
  await expect(page).toHaveTitle(/Al Sadu/);
  await page.goto("/#/host/%");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/#/impact");
  await expect(
    page.getByRole("heading", { name: copy.en.impactTitle }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: copy.en.impactTitle }),
  ).toBeVisible();
});
