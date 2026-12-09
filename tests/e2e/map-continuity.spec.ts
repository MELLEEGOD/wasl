import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { copy } from "../../src/lib/i18n";
import { producers, zoneNames } from "../../src/lib/data";

const tile = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
  "base64",
);
async function open(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page
    .getByRole("button", { name: copy.en.streetMap, exact: true })
    .click();
  await expect(page.locator(".map-label")).toHaveCount(5);
  await expect(page.locator(".leaflet-tile-loaded").first()).toBeVisible();
  await expect(
    page.locator(".leaflet-tile:not(.leaflet-tile-loaded)"),
  ).toHaveCount(0);
}

for (const width of [390, 1280])
  test(`${width}: traffic and language preserve viewport and marker identity`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.route("**/*.tile.openstreetmap.org/**", (route) =>
      route.fulfill({ contentType: "image/png", body: tile }),
    );
    await open(page);
    await page.locator(".leaflet-control-zoom-in").click();
    await page.locator(".leaflet-map").scrollIntoViewIfNeeded();
    const beforeDrag = await page
      .locator(".leaflet-map-pane")
      .getAttribute("style");
    const bounds = (await page.locator(".leaflet-map").boundingBox())!;
    await page.mouse.move(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height * 0.75,
    );
    await page.mouse.down();
    await page.mouse.move(
      bounds.x + bounds.width / 2 + 40,
      bounds.y + bounds.height * 0.75 + 15,
      { steps: 4 },
    );
    await page.mouse.up();
    await expect(page.locator(".leaflet-map-pane")).not.toHaveAttribute(
      "style",
      beforeDrag!,
    );
    const marker = page
      .locator(".map-label")
      .filter({ hasText: zoneNames.mezairaa.en });
    await marker.evaluate((element) => {
      element.setAttribute("data-preserved", "zone");
      (element as HTMLElement).focus({ preventScroll: true });
    });
    const preserved = page.locator('.map-label[data-preserved="zone"]');
    await expect(preserved).toBeFocused();
    await page
      .locator(".leaflet-tile-pane")
      .evaluate((element) => element.setAttribute("data-preserved", "tiles"));
    const viewport = await page
      .locator(".leaflet-map-pane")
      .getAttribute("style");
    // Change traffic without the physical click's own focus movement.
    await page
      .getByRole("button", { name: copy.en.previewBoost, exact: true })
      .evaluate((element) => (element as HTMLButtonElement).click());
    await expect(preserved).toContainText("2.5×");
    await expect(preserved).toBeFocused();
    await expect(page.locator(".leaflet-tile-pane")).toHaveAttribute(
      "data-preserved",
      "tiles",
    );
    await expect(page.locator(".leaflet-map-pane")).toHaveAttribute(
      "style",
      viewport!,
    );
    await expect(
      page.locator('.leaflet-overlay-pane path[stroke="#a84d34"]'),
    ).toHaveCount(1);
    await page.getByRole("button", { name: "عربي", exact: false }).click();
    await expect(preserved).toContainText(zoneNames.mezairaa.ar);
    await expect(preserved.locator("span")).toHaveAttribute("lang", "ar");
    await expect(preserved.locator("span")).toHaveAttribute("dir", "rtl");
    await expect(page.locator(".leaflet-map-pane")).toHaveAttribute(
      "style",
      viewport!,
    );
    await expect(page.locator(".leaflet-tile-pane")).toHaveAttribute(
      "data-preserved",
      "tiles",
    );
    const audit = await new AxeBuilder({ page })
      .include(".oasis-section")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      audit.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      ),
    ).toEqual([]);
    const sidr = producers.find((p) => p.id === "sidr")!;
    const pin = page.getByRole("button", {
      name: `${copy.ar.meetHost}: ${sidr.name.ar}`,
      exact: true,
    });
    await pin.focus();
    await expect(pin).toBeFocused();
    await page.keyboard.press(width === 390 ? "Space" : "Enter");
    await expect(page).toHaveURL(/#\/host\/sidr$/);
    await expect(page.locator("#host-profile")).toHaveValue("sidr");
  });

test("a cross-tab check-in updates traffic without replacing the focused marker", async ({
  page,
  context,
}) => {
  await context.route("**/*.tile.openstreetmap.org/**", (route) =>
    route.fulfill({ contentType: "image/png", body: tile }),
  );
  await open(page);
  await page
    .locator(".map-label")
    .filter({ hasText: zoneNames.mezairaa.en })
    .evaluate((element) => {
      element.setAttribute("data-preserved", "zone");
      (element as HTMLElement).focus();
    });
  const viewport = await page
    .locator(".leaflet-map-pane")
    .getAttribute("style");
  const other = await context.newPage();
  await other.goto("/#/host/dabbas");
  await other
    .getByRole("button", { name: copy.en.testVisit, exact: true })
    .click();
  await expect(other.locator("article.certificate")).toHaveCount(1);
  await expect(
    page
      .locator(".zone-metrics > div")
      .filter({ hasText: zoneNames.mezairaa.en }),
  ).toContainText("13");
  await expect(page.locator('.map-label[data-preserved="zone"]')).toBeFocused();
  await expect(page.locator(".leaflet-map-pane")).toHaveAttribute(
    "style",
    viewport!,
  );
  await other.close();
});

test("tile fallback and retry retain the selected oasis after language and traffic updates", async ({
  page,
}) => {
  let fail = false;
  await page.route("**/*.tile.openstreetmap.org/**", (route) =>
    fail
      ? route.abort()
      : route.fulfill({ contentType: "image/png", body: tile }),
  );
  await open(page);
  await page
    .getByRole("button", { name: copy.en.previewBoost, exact: true })
    .click();
  await page.getByRole("button", { name: "عربي", exact: false }).click();
  await page
    .locator(".zone-tabs")
    .getByRole("button", { name: zoneNames.hameem.ar, exact: true })
    .click();
  fail = true;
  await page.locator(".leaflet-control-zoom-in").click();
  await expect(
    page.getByText(copy.ar.tileFailure, { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".vector-map")).toBeVisible();
  await expect(page.locator(".route-info")).toContainText("75");
  fail = false;
  await page
    .getByRole("button", { name: copy.ar.streetMap, exact: true })
    .click();
  await expect(page.locator(".map-label")).toHaveCount(5);
  await expect(
    page.getByText(copy.ar.tileFailure, { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.locator('.leaflet-overlay-pane path[stroke-width="4"]'),
  ).toHaveCount(1);
  await expect(
    page
      .locator(".zone-tabs")
      .getByRole("button", { name: zoneNames.hameem.ar, exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
