import { test, expect } from "@playwright/test";
import { copy } from "../../src/lib/i18n";
import { generateHandshake } from "../../src/lib/crypto-handshake";
import QRCode from "qrcode";

for (const lang of ["en", "ar"] as const)
  for (const width of [320, 390, 1280])
    test(`${lang} ${width}: passport prioritizes capture and keeps it usable after a first visit`, async ({
      page,
    }) => {
      const t = copy[lang];
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/#/passport");
      if (lang === "ar")
        await page.getByRole("button", { name: "عربي", exact: false }).click();
      await page.evaluate(() => document.fonts.ready);
      await expect(
        page.getByRole("heading", { level: 1, name: t.passport }),
      ).toBeVisible();
      await expect(page.locator(".passport-intro")).toBeVisible();
      await expect(page.locator("#qr-upload")).toHaveCount(1);
      const camera = page.getByRole("button", { name: t.camera, exact: true });
      const upload = page.locator('label[for="qr-upload"]');
      for (const action of [camera, upload]) {
        const box = (await action.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.y + box.height).toBeLessThan(650);
      }
      await camera.focus();
      await page.keyboard.press("Tab");
      await expect(page.locator("#qr-upload")).toBeFocused();
      await expect(upload).toHaveCSS("outline-style", "solid");
      await expect(upload).toHaveCSS("outline-width", "2px");
      await expect(page.locator("#qr-upload")).toHaveAccessibleDescription(
        t.uploadHint,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `test-results/passport-intake-${lang}-${width}-empty.png`,
        fullPage: true,
      });

      const buffer = await QRCode.toBuffer(await generateHandshake("dabbas"), {
        width: 850,
        margin: 3,
      });
      await page
        .locator("#qr-upload")
        .setInputFiles({ name: "visit.png", mimeType: "image/png", buffer });
      await expect(page.locator("article.certificate")).toHaveCount(1);
      await expect(page.locator(".passport-intro")).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: t.savedConnections }),
      ).toBeVisible();
      await expect(page.locator("#qr-upload")).toHaveCount(1);
      expect(
        await page
          .locator(".scanner")
          .evaluate((element) =>
            Boolean(
              element.compareDocumentPosition(
                document.querySelector("article.certificate")!,
              ) & Node.DOCUMENT_POSITION_FOLLOWING,
            ),
          ),
      ).toBe(true);
      await page.screenshot({
        path: `test-results/passport-intake-${lang}-${width}-saved.png`,
        fullPage: true,
      });
    });

test("the empty passport offers a real path to discover hosts", async ({
  page,
}) => {
  await page.goto("/#/passport");
  await page.getByRole("link", { name: copy.en.findHost }).click();
  await expect(page).toHaveURL(/#\/explore$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    copy.en.heroTitle,
  );
  await expect(page.locator("#main")).toBeFocused();
});
