import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { copy } from "../../src/lib/i18n";
import { producers } from "../../src/lib/data";

for (const lang of ["en", "ar"] as const)
  for (const width of [390, 1280])
    test(`${lang} ${width}: bilingual discovery, empty recovery and host-return continuity work offline`, async ({
      page,
      context,
    }) => {
      const t = copy[lang];
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      if (lang === "ar")
        await page.getByRole("button", { name: "عربي", exact: false }).click();
      const directory = page.getByRole("region", {
        name: t.producersTitle,
        exact: true,
      });
      const search = directory.getByRole("searchbox", {
        name: t.searchCommunity,
      });
      const category = directory.getByRole("combobox", { name: t.filter });
      await expect(directory.locator(".producer-card")).toHaveCount(10);
      await search.fill(lang === "en" ? "حمـيم" : "HAMEEM");
      await expect(directory.locator(".producer-card")).toHaveCount(2);
      await category.selectOption("honey");
      await expect(directory.locator(".producer-card")).toHaveCount(1);
      await expect(directory.locator(".producer-card h3")).toHaveText(
        producers.find((p) => p.id === "sidr")!.name[lang],
      );
      await search.fill("Qutuf");
      await expect(directory.locator(".producer-card")).toHaveCount(0);
      await expect(
        directory.getByRole("heading", { name: t.noCommunityMatches }),
      ).toBeVisible();
      await expect(directory.locator("#community-results")).toHaveAttribute(
        "aria-live",
        "polite",
      );
      await directory
        .getByRole("button", { name: t.resetCommunity, exact: true })
        .click();
      await expect(search).toBeFocused();
      await expect(search).toHaveValue("");
      await expect(category).toHaveValue("all");
      await expect(directory.locator(".producer-card")).toHaveCount(10);
      await search.fill("Mezaira'a");
      await category.selectOption("dates");
      await expect(directory.locator(".producer-card")).toHaveCount(2);
      await directory
        .locator(".producer-card")
        .first()
        .getByRole("button", { name: t.meetHost, exact: false })
        .click();
      await expect(page).toHaveURL(/#\/host\/dabbas$/);
      await expect(page.locator("#host-profile")).toHaveValue("dabbas");
      await page.goBack();
      await expect(search).toHaveValue("Mezaira'a");
      await expect(category).toHaveValue("dates");
      await expect(directory.locator(".producer-card")).toHaveCount(2);
      const next = lang === "en" ? "ar" : "en";
      await page
        .getByRole("button", {
          name: lang === "en" ? "عربي" : "EN",
          exact: false,
        })
        .click();
      const current = page.getByRole("region", {
        name: copy[next].producersTitle,
        exact: true,
      });
      const currentSearch = current.getByRole("searchbox", {
        name: copy[next].searchCommunity,
      });
      await expect(currentSearch).toHaveValue("Mezaira'a");
      await expect(current.locator(".producer-card h3")).toHaveText(
        producers.filter((p) => p.zone === "mezairaa").map((p) => p.name[next]),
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
      await current
        .getByRole("button", { name: copy[next].resetCommunity, exact: true })
        .click();
      await currentSearch.fill("Al-Sadu");
      await expect(current.locator(".producer-card")).toHaveCount(1);
      await expect(current.locator(".producer-card h3")).toHaveText(
        producers.find((p) => p.id === "sadu")!.name[next],
      );
      const format = new Intl.NumberFormat(
        next === "ar" ? "ar-u-nu-arab" : "en",
      );
      await expect(current.locator("#community-results bdi")).toHaveText(
        `${format.format(1)} / ${format.format(10)}`,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const audit = await new AxeBuilder({ page })
        .include(".community")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        audit.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        ),
      ).toEqual([]);
      await current.screenshot({
        path: `test-results/community-discovery-${next}-${width}.png`,
      });
    });
