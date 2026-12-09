import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { copy, type Lang } from "../../src/lib/i18n";
import { generateHandshake } from "../../src/lib/crypto-handshake";

async function record(page: Page, hosts: string[], lang: Lang = "en") {
  const t = copy[lang];
  await page.goto("/#/passport");
  await page.getByText(t.pasteCode, { exact: true }).click();
  for (const [index, host] of hosts.entries()) {
    await page.locator("#qr-text").fill(await generateHandshake(host));
    await page.getByRole("button", { name: t.verify, exact: true }).click();
    await expect(page.locator("article.certificate")).toHaveCount(index + 1);
  }
  await page
    .getByRole("navigation")
    .getByRole("link", { name: t.impact, exact: true })
    .click();
}

for (const lang of ["en", "ar"] as const)
  for (const width of [390, 1280])
    test(`${lang} ${width}: report distinguishes no data, explains visit share and exports only aggregates offline`, async ({
      page,
      context,
    }) => {
      const t = copy[lang];
      const locale = lang === "ar" ? "ar-u-nu-arab" : "en";
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/#/impact");
      if (lang === "ar")
        await page.getByRole("button", { name: "عربي", exact: false }).click();
      await expect(page.locator(".impact-empty")).toContainText(
        t.impactEmptyTitle,
      );
      await expect(
        page.locator(".impact-percentage, .impact-share-bar"),
      ).toHaveCount(0);
      await expect(page.locator(".impact-totals > div")).toHaveCount(4);
      await page.screenshot({
        path: `test-results/impact-report-${lang}-${width}-empty.png`,
        fullPage: true,
      });
      await page
        .getByRole("link", { name: t.recordFirstVisit, exact: true })
        .click();
      await expect(page).toHaveURL(/#\/passport$/);
      await expect(page.locator("#qr-upload")).toBeAttached();
      await record(page, ["dabbas", "khalas", "dates"], lang);
      await expect(page.locator(".impact-empty")).toHaveCount(0);
      await expect(page.locator(".impact-percentage")).toHaveText(
        new Intl.NumberFormat(locale, {
          style: "percent",
          maximumFractionDigits: 0,
        }).format(0.67),
      );
      await expect(page.locator(".impact-ratio bdi")).toHaveText([
        new Intl.NumberFormat(locale).format(2),
        new Intl.NumberFormat(locale).format(3),
      ]);
      await expect(page.locator(".impact-share-bar > span")).toHaveAttribute(
        "style",
        "width: 67%;",
      );
      await expect(
        page.locator(".impact-totals > div").filter({ hasText: t.reorders }),
      ).toContainText(t.inquiryMeaning);
      await expect(
        page
          .locator(".impact-totals > div")
          .filter({ hasText: t.certificates })
          .locator("dd"),
      ).toHaveText(new Intl.NumberFormat(locale).format(3));
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        audit.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        ),
      ).toEqual([]);
      await page.screenshot({
        path: `test-results/impact-report-${lang}-${width}-saved.png`,
        fullPage: true,
      });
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
      await expect(page.locator(".impact-ratio bdi")).toHaveCount(2);
      const downloaded = page.waitForEvent("download");
      await page
        .getByRole("button", { name: t.exportJson, exact: true })
        .click();
      const file = await downloaded;
      const rows = JSON.parse(await readFile((await file.path())!, "utf8"));
      expect(rows).toHaveLength(5);
      expect(
        rows.find((row: { zone: string }) => row.zone === "moreeb")
          .certificates,
      ).toBe(1);
      expect(
        rows.find((row: { zone: string }) => row.zone === "mezairaa")
          .certificates,
      ).toBe(2);
      for (const row of rows)
        expect(Object.keys(row).sort()).toEqual([
          "certificates",
          "reorders",
          "youthCredits",
          "youthHours",
          "zone",
        ]);
      await expect(page.locator(".impact-export-feedback")).toHaveText(
        t.impactExportStarted,
      );
    });

test("a hub-only visit is a real zero share rather than the no-data state", async ({
  page,
}) => {
  await record(page, ["dates"]);
  await expect(page.locator(".impact-empty")).toHaveCount(0);
  await expect(page.locator(".impact-percentage")).toHaveText("0%");
  await expect(page.locator(".impact-ratio bdi")).toHaveText(["0", "1"]);
});

test("an export failure is recoverable without losing or fabricating report data", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = URL.createObjectURL;
    let fail = true;
    URL.createObjectURL = (blob) => {
      if (fail) {
        fail = false;
        throw new Error("unavailable");
      }
      return original(blob);
    };
  });
  await page.goto("/#/impact");
  await page
    .getByRole("button", { name: copy.en.exportCsv, exact: true })
    .click();
  await expect(page.getByRole("alert")).toHaveText(copy.en.impactExportError);
  await expect(page.locator(".impact-empty")).toBeVisible();
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: copy.en.exportCsv, exact: true })
    .click();
  const file = await downloaded;
  expect(
    (await readFile((await file.path())!, "utf8")).split("\r\n"),
  ).toHaveLength(6);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator(".impact-export-feedback")).toHaveText(
    copy.en.impactExportStarted,
  );
});
