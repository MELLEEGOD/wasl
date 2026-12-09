import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { copy } from "../../src/lib/i18n";

async function serveBuild() {
  let blockFonts = false;
  let update = false;
  const types: Record<string, string> = {
    html: "text/html",
    js: "text/javascript",
    css: "text/css",
    json: "application/json",
  };
  const server = createServer(async (request, response) => {
    const path = new URL(request.url!, "http://localhost").pathname;
    if (blockFonts && path === "/fonts/manifest.json") {
      response.writeHead(503).end();
      return;
    }
    const file = path === "/" ? "/index.html" : path;
    try {
      const body = await readFile(`dist${file}`);
      const type = types[file.split(".").pop()!] ?? "application/octet-stream";
      response.writeHead(200, {
        "Content-Type": type,
        "Cache-Control": "no-store",
      });
      response.end(
        update && path === "/sw.js"
          ? body
              .toString()
              .replace(
                /const CACHE = "wasl-[^"]+";/,
                'const CACHE = "wasl-browser-test-update";',
              )
          : body,
      );
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing preview port");
  return {
    url: `http://127.0.0.1:${address.port}/`,
    failFonts: (fail: boolean) => {
      blockFonts = fail;
    },
    publishUpdate: () => {
      update = true;
    },
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

test("a failed precache offers a retry and reaches ready only after control", async ({
  page,
  context,
}) => {
  const preview = await serveBuild();
  try {
    preview.failFonts(true);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(preview.url);
    await page.locator(".language").click();
    const status = page.locator(".offline-status");
    await expect(status).toContainText(copy.ar.cacheFailed);
    expect(
      await page.evaluate(() => navigator.serviceWorker.controller),
    ).toBeNull();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: "test-results/offline-failure-ar.png" });
    preview.failFonts(false);
    await status
      .getByRole("button", { name: copy.ar.cacheRetry })
      .press("Enter");
    await expect(status.locator("[aria-live]")).toBeFocused();
    await expect(status).toContainText(copy.ar.installed);
    expect(
      await page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    ).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(status).toContainText(copy.ar.installed);
  } finally {
    preview.close();
  }
});

test("an installed update waits for the open page before replacing its cache", async ({
  page,
  context,
}) => {
  const preview = await serveBuild();
  try {
    await page.goto(preview.url);
    await expect(page.locator(".offline-status")).toContainText(
      copy.en.installed,
    );
    const original = await page.evaluate(async () => (await caches.keys())[0]);
    preview.publishUpdate();
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    await expect(page.locator(".offline-status")).toContainText(
      copy.en.cacheUpdate,
    );
    expect(
      await page.evaluate(async () =>
        Boolean((await navigator.serviceWorker.ready).waiting),
      ),
    ).toBe(true);
    expect(await page.evaluate((key) => caches.has(key), original)).toBe(true);
    await page.screenshot({ path: "test-results/offline-update-en.png" });
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto(preview.url);
    await expect
      .poll(() => reopened.evaluate(() => caches.keys()))
      .toEqual(["wasl-browser-test-update"]);
    await expect(reopened.locator(".offline-status")).toContainText(
      copy.en.installed,
    );
  } finally {
    preview.close();
  }
});
