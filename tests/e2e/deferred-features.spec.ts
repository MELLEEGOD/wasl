import { test, expect } from "@playwright/test";
import { readdir } from "node:fs/promises";
import QRCode from "qrcode";
import { copy } from "../../src/lib/i18n";
import { generateHandshake } from "../../src/lib/crypto-handshake";

test("Explore executes only the entry script and precaches every feature for first use offline", async ({
  page,
  context,
}) => {
  const assets = (await readdir("dist/assets")).filter((name) =>
    /\.(js|css)$/.test(name),
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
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
  const executed = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((url) => new URL(url).pathname.endsWith(".js")),
  );
  expect(executed).toHaveLength(1);
  expect(new URL(executed[0]).pathname).toMatch(/\/assets\/index-.*\.js$/);
  expect(
    await page.evaluate(async (names) => {
      const cacheNames = await caches.keys();
      const cache = await caches.open(
        cacheNames.find((name) => name.startsWith("wasl-"))!,
      );
      return Promise.all(
        names.map(async (name) =>
          Boolean(await cache.match(`/assets/${name}`, { ignoreVary: true })),
        ),
      );
    }, assets),
  ).toEqual(assets.map(() => true));

  await context.setOffline(true);
  await page
    .getByRole("navigation")
    .getByRole("link", { name: copy.en.host })
    .click();
  await expect(page.getByAltText(copy.en.liveQr)).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: copy.en.passport })
    .click();
  const buffer = await QRCode.toBuffer(await generateHandshake("dabbas"), {
    width: 850,
    margin: 3,
  });
  await page
    .locator("#qr-upload")
    .setInputFiles({ name: "visit.png", mimeType: "image/png", buffer });
  await expect(page.locator("article.certificate")).toHaveCount(1);
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: copy.en.giftCard, exact: true })
    .click();
  const card = await downloaded;
  expect(await card.failure()).toBeNull();
  await page.locator("#qr-upload").setInputFiles((await card.path())!);
  await expect(page.locator(".notification")).toContainText(
    copy.en.certificateValid,
  );
});

test.describe("library loading failures and cancellation", () => {
  test.use({ serviceWorkers: "block" });

  test("an unavailable map library returns to the usable vector map", async ({
    page,
  }) => {
    await page.route("**/assets/leaflet-src-*.js", (route) => route.abort());
    await page.goto("/");
    await page
      .getByRole("button", { name: copy.en.streetMap, exact: true })
      .click();
    await expect(
      page.getByText(copy.en.tileFailure, { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".vector-map")).toBeVisible();
    await page
      .getByRole("button", { name: "Hameem Oasis", exact: true })
      .click();
    await expect(page.locator(".route-info")).toContainText("75");
  });

  test("an unavailable decoder leaves manual verification available", async ({
    page,
  }) => {
    await page.route("**/assets/jsQR-*.js", (route) => route.abort());
    await page.goto("/#/passport");
    const buffer = await QRCode.toBuffer(await generateHandshake("dabbas"), {
      width: 850,
      margin: 3,
    });
    await page
      .locator("#qr-upload")
      .setInputFiles({ name: "visit.png", mimeType: "image/png", buffer });
    await expect(page.getByRole("alert")).toContainText(
      copy.en.decoderUnavailable,
    );
    await expect(page.locator("article.certificate")).toHaveCount(0);
    await page.getByText(copy.en.pasteCode, { exact: true }).click();
    await page.locator("#qr-text").fill(await generateHandshake("dabbas"));
    await page
      .getByRole("button", { name: copy.en.verify, exact: true })
      .click();
    await expect(page.locator("article.certificate")).toHaveCount(1);
  });

  test("leaving the street map during its download does not create a detached map", async ({
    page,
  }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/assets/leaflet-src-*.js", async (route) => {
      await gate;
      await route.continue();
    });
    await page.route("**/*.tile.openstreetmap.org/**", (route) =>
      route.abort(),
    );
    await page.goto("/");
    const loading = page.waitForRequest("**/assets/leaflet-src-*.js");
    await page
      .getByRole("button", { name: copy.en.streetMap, exact: true })
      .click();
    await loading;
    await expect(
      page.getByText(copy.en.loadingMap, { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: copy.en.vectorMap, exact: true })
      .click();
    release();
    await expect(page.locator(".vector-map")).toBeVisible();
    await page
      .getByRole("button", { name: copy.en.streetMap, exact: true })
      .click();
    await expect(
      page.getByText(copy.en.tileFailure, { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".vector-map")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
