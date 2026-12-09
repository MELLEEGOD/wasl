import { test, expect, type Page, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { copy, type Lang } from "../../src/lib/i18n";
import { generateHandshake } from "../../src/lib/crypto-handshake";
import { riddleIndex } from "../../src/lib/progression";

async function visit(page: Page, id: string, lang: Lang) {
  await page.goto("/#/passport");
  if (lang === "ar")
    await page.getByRole("button", { name: "عربي", exact: false }).click();
  await page.getByText(copy[lang].pasteCode, { exact: true }).click();
  await page
    .locator("#qr-text")
    .fill(await generateHandshake(id, await page.evaluate(() => Date.now())));
  await page
    .getByRole("button", { name: copy[lang].verify, exact: true })
    .click();
  await expect(page.locator("article.certificate")).toHaveCount(1);
}
async function checkModal(
  page: Page,
  dialog: Locator,
  lang: Lang,
  small: boolean,
) {
  await page.evaluate(() => document.fonts.ready);
  expect(await dialog.evaluate((element) => element.matches(":modal"))).toBe(
    true,
  );
  const close = dialog.getByRole("button", {
    name: copy[lang].close,
    exact: true,
  });
  await expect(close).toBeFocused();
  await page.locator(".language").evaluate((element) => element.focus());
  await expect(close).toBeFocused();
  const scroll = await page.evaluate(() => scrollY);
  await page.mouse.move(5, 5);
  await page.mouse.wheel(0, 500);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  if (small) {
    // Simulate 2× text enlargement with reflow, including headings and controls.
    await dialog.evaluate((element) => {
      for (const text of element.querySelectorAll<HTMLElement>(
        "h2,p,label,button,select,input",
      ))
        text.style.fontSize = `${parseFloat(getComputedStyle(text).fontSize) * 2}px`;
    });
  }
  const bounds = (await dialog.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
  const before = (await close.boundingBox())!;
  expect(before.height).toBeGreaterThanOrEqual(44);
  await dialog.locator(".modal-body").evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const after = (await close.boundingBox())!;
  expect(after.y).toBe(before.y);
  await expect(close).toBeVisible();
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
}

async function moveFocus(
  page: Page,
  dialog: Locator,
  key: "Tab" | "Shift+Tab",
) {
  // Chromium allows a browser-focus stop at the native traversal boundary.
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.keyboard.press(key);
    const position = await dialog.evaluate((element) => ({
      browser: document.activeElement === document.body,
      inside: element.contains(document.activeElement),
    }));
    if (!position.browser) {
      expect(position.inside).toBe(true);
      return;
    }
  }
  throw new Error("Keyboard did not return to dialog content");
}

for (const lang of ["en", "ar"] as const)
  for (const viewport of [
    { width: 320, height: 480 },
    { width: 1280, height: 800 },
  ]) {
    test(`${lang} ${viewport.width}: native inquiry modal contains focus and scroll, then restores its trigger`, async ({
      page,
    }) => {
      const t = copy[lang];
      await page.setViewportSize(viewport);
      await visit(page, "dabbas", lang);
      const trigger = page.getByRole("button", {
        name: t.reorder,
        exact: true,
      });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: t.deliveryInquiry });
      await checkModal(page, dialog, lang, viewport.width === 320);
      const close = dialog.getByRole("button", { name: t.close, exact: true });
      await close.focus();
      await moveFocus(page, dialog, "Shift+Tab");
      await expect(
        dialog.getByRole("link", { name: t.openWhatsApp }),
      ).toBeFocused();
      await moveFocus(page, dialog, "Tab");
      await expect(close).toBeFocused();
      await dialog.getByLabel(t.deliveryCity).selectOption("dubai");
      await expect(
        dialog.getByRole("link", { name: t.openWhatsApp }),
      ).toHaveAttribute("href", new RegExp(encodeURIComponent(t.dubai)));
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        audit.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        ),
      ).toEqual([]);
      await dialog.locator(".modal-body").evaluate((element) => {
        element.scrollTop = 0;
      });
      await page.screenshot({
        path: `test-results/modal-inquiry-${lang}-${viewport.width}.png`,
      });
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await page.locator(".language").focus();
      await expect(page.locator(".language")).toBeFocused();
    });

    test(`${lang} ${viewport.width}: story modal supports enlarged text, timed Enter submission and focus return`, async ({
      page,
    }) => {
      const t = copy[lang];
      await page.setViewportSize(viewport);
      await page.clock.install();
      await visit(page, "guide", lang);
      const dialog = page.getByRole("dialog");
      await checkModal(page, dialog, lang, viewport.width === 320);
      const close = dialog.getByRole("button", { name: t.close, exact: true });
      await close.focus();
      await moveFocus(page, dialog, "Shift+Tab");
      await expect(dialog.getByLabel(t.passphrase)).toBeFocused();
      await moveFocus(page, dialog, "Tab");
      await expect(close).toBeFocused();
      await dialog.getByLabel(t.passphrase).fill("palm");
      await dialog.getByLabel(t.passphrase).press("Enter");
      await expect(
        dialog.getByRole("button", { name: t.completeChallenge }),
      ).toBeDisabled();
      await page.clock.fastForward(61000);
      await dialog.getByLabel(t.passphrase).fill("wrong");
      await dialog.getByLabel(t.passphrase).press("Enter");
      await expect(dialog.getByRole("alert")).toHaveText(t.riddleError);
      await expect(dialog.getByLabel(t.passphrase)).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        audit.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        ),
      ).toEqual([]);
      await dialog.locator(".modal-body").evaluate((element) => {
        element.scrollTop = 0;
      });
      await page.screenshot({
        path: `test-results/modal-story-${lang}-${viewport.width}.png`,
      });
      const answer =
        riddleIndex(await page.evaluate(() => Date.now())) === 0
          ? "palm"
          : "sadu";
      await dialog.getByLabel(t.passphrase).fill(answer);
      await dialog.getByLabel(t.passphrase).press("Enter");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator(".notification")).toContainText(t.youthSuccess);
      const trigger = page.getByRole("button", {
        name: t.heritageChallenge,
        exact: true,
      });
      await trigger.click();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    });
  }

test("a story save failure appears inside the modal and can be retried without duplicate credits", async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    Object.assign(window, { denyYouthSave: true });
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        key === "wasl-passport" &&
        (window as typeof window & { denyYouthSave: boolean }).denyYouthSave &&
        JSON.parse(value).events.some(
          (event: { type: string }) => event.type === "youth",
        )
      )
        throw new DOMException("quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await visit(page, "guide", "en");
  await page.clock.fastForward(61000);
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel(copy.en.passphrase)
    .fill(
      riddleIndex(await page.evaluate(() => Date.now())) === 0
        ? "palm"
        : "sadu",
    );
  await dialog.getByLabel(copy.en.passphrase).press("Enter");
  await expect(dialog.getByRole("alert")).toHaveText(copy.en.storageError);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("wasl-passport")!).events.filter(
          (event: { type: string }) => event.type === "youth",
        ).length,
    ),
  ).toBe(0);
  await page.evaluate(() => {
    (window as typeof window & { denyYouthSave: boolean }).denyYouthSave =
      false;
  });
  await dialog.getByLabel(copy.en.passphrase).press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("wasl-passport")!).events.filter(
          (event: { type: string }) => event.type === "youth",
        ).length,
    ),
  ).toBe(1);
});
