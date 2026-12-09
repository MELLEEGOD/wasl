import { test, expect, type Page } from "@playwright/test";
import QRCode from "qrcode";
import { copy, type Lang } from "../../src/lib/i18n";
import { generateHandshake } from "../../src/lib/crypto-handshake";

async function visit(page: Page, lang: Lang = "en") {
  await page.goto("/#/passport");
  if (lang === "ar")
    await page.getByRole("button", { name: "عربي", exact: false }).click();
}
async function image(page: Page, host = "dabbas") {
  await page.locator("#qr-upload").setInputFiles({
    name: `${host}.png`,
    mimeType: "image/png",
    buffer: await QRCode.toBuffer(await generateHandshake(host), {
      width: 850,
      margin: 3,
    }),
  });
}
async function delayFirstImage(page: Page) {
  await page.addInitScript(() => {
    const state = window as typeof window & {
      releaseImage?: () => void;
      closedImages: number;
    };
    state.closedImages = 0;
    const original = window.createImageBitmap;
    let first = true;
    window.createImageBitmap = async (source: ImageBitmapSource) => {
      const bitmap = await original(source);
      const close = bitmap.close.bind(bitmap);
      Object.defineProperty(bitmap, "close", {
        value: () => {
          state.closedImages++;
          close();
        },
      });
      if (first) {
        first = false;
        await new Promise<void>((resolve) => {
          state.releaseImage = resolve;
        });
      }
      return bitmap;
    };
  });
}
async function releaseImage(page: Page) {
  await page.evaluate(async () => {
    (window as typeof window & { releaseImage: () => void }).releaseImage();
    await new Promise(requestAnimationFrame);
  });
}

for (const lang of ["en", "ar"] as const)
  test(`${lang}: file errors identify size, unreadable images and missing QR codes, then recover`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const t = copy[lang];
    await visit(page, lang);
    const upload = page.locator("#qr-upload");
    const error = page.locator(".scanner").getByRole("alert");
    await upload.setInputFiles({
      name: "large.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(12000001),
    });
    await expect(error).toHaveText(t.imageTooLarge);
    await upload.setInputFiles({
      name: "broken.png",
      mimeType: "image/png",
      buffer: Buffer.from("not an image"),
    });
    await expect(error).toHaveText(t.imageUnreadable);
    const blank = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 100;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "white";
      context.fillRect(0, 0, 100, 100);
      return canvas.toDataURL().split(",")[1];
    });
    await upload.setInputFiles({
      name: "blank.png",
      mimeType: "image/png",
      buffer: Buffer.from(blank, "base64"),
    });
    await expect(error).toHaveText(t.imageNoQr);
    await expect(page.locator("article.certificate")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page
      .locator(".scanner")
      .screenshot({ path: `test-results/scanner-error-${lang}.png` });
    await image(page);
    await expect(page.locator("article.certificate")).toHaveCount(1);
    await expect(error).toHaveCount(0);
  });

test("a newer upload supersedes an older decode and both bitmaps are closed", async ({
  page,
}) => {
  await delayFirstImage(page);
  await visit(page);
  await image(page);
  await page.waitForFunction(() =>
    Boolean(
      (window as typeof window & { releaseImage?: () => void }).releaseImage,
    ),
  );
  await expect(page.locator(".scanner-feedback")).toHaveText(
    copy.en.scannerReading,
  );
  await image(page, "khalas");
  await expect(page.locator("article.certificate")).toHaveCount(1);
  await expect(page.locator("article.certificate")).toContainText(
    "Khalas Palm Garden",
  );
  await releaseImage(page);
  await expect(page.locator("article.certificate")).toHaveCount(1);
  expect(
    await page.evaluate(
      () => (window as typeof window & { closedImages: number }).closedImages,
    ),
  ).toBe(2);
});

for (const action of ["cancel", "navigate", "manual"] as const)
  test(`${action}: a delayed upload cannot submit after its request is replaced`, async ({
    page,
  }) => {
    await delayFirstImage(page);
    await visit(page);
    await image(page);
    await page.waitForFunction(() =>
      Boolean(
        (window as typeof window & { releaseImage?: () => void }).releaseImage,
      ),
    );
    if (action === "cancel") {
      await page
        .getByRole("button", { name: copy.en.cancelScan, exact: true })
        .click();
      await expect(page.locator(".scanner-feedback")).toHaveText(
        copy.en.scannerCancelled,
      );
    } else if (action === "navigate") {
      await page
        .getByRole("navigation")
        .getByRole("link", { name: copy.en.explore, exact: true })
        .click();
    } else {
      await page.getByText(copy.en.pasteCode, { exact: true }).click();
      await page.locator("#qr-text").fill(await generateHandshake("sidr"));
      await page
        .getByRole("button", { name: copy.en.verify, exact: true })
        .click();
      await expect(page.locator("article.certificate")).toHaveCount(1);
    }
    await releaseImage(page);
    if (action === "navigate") {
      await expect(page.locator("main h1")).toHaveText(copy.en.heroTitle);
      await page
        .getByRole("navigation")
        .getByRole("link", { name: copy.en.passport, exact: true })
        .click();
    }
    await expect(page.locator("article.certificate")).toHaveCount(
      action === "manual" ? 1 : 0,
    );
    if (action === "manual")
      await expect(page.locator("article.certificate")).toContainText("Sidr");
    expect(
      await page.evaluate(
        () => (window as typeof window & { closedImages: number }).closedImages,
      ),
    ).toBe(1);
  });

test("cancelling camera permission releases a stream that arrives late", async ({
  page,
}) => {
  await visit(page);
  await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    const stream = canvas.captureStream(10);
    Object.assign(window, { scannerStream: stream });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: () =>
        new Promise<MediaStream>((resolve) =>
          Object.assign(window, { releaseCamera: () => resolve(stream) }),
        ),
    });
  });
  await page.getByRole("button", { name: copy.en.camera, exact: true }).click();
  await page.waitForFunction(() =>
    Boolean(
      (window as typeof window & { releaseCamera?: () => void }).releaseCamera,
    ),
  );
  await expect(page.locator(".scanner-feedback")).toHaveText(
    copy.en.scannerOpening,
  );
  await page
    .getByRole("button", { name: copy.en.cancelScan, exact: true })
    .click();
  await page.evaluate(() =>
    (window as typeof window & { releaseCamera: () => void }).releaseCamera(),
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as typeof window & { scannerStream: MediaStream }).scannerStream
          .getTracks()
          .every((track) => track.readyState === "ended"),
      ),
    )
    .toBe(true);
  await expect(page.locator(".scanner-feedback")).toHaveText(
    copy.en.scannerCancelled,
  );
  await expect(page.locator(".scanner video")).toBeHidden();
});

test("stopping while playback starts prevents a late camera frame loop", async ({
  page,
}) => {
  await visit(page);
  await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    const stream = canvas.captureStream(10);
    const state = window as typeof window & {
      scannerStream: MediaStream;
      releasePlayback?: () => void;
      frameRequests: number;
      originalFrame: typeof requestAnimationFrame;
    };
    state.scannerStream = stream;
    state.frameRequests = 0;
    state.originalFrame = requestAnimationFrame;
    window.requestAnimationFrame = (callback) => {
      state.frameRequests++;
      return state.originalFrame(callback);
    };
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => stream,
    });
    HTMLMediaElement.prototype.play = () =>
      new Promise<void>((resolve) => {
        state.releasePlayback = resolve;
      });
  });
  await page.getByRole("button", { name: copy.en.camera, exact: true }).click();
  await page.waitForFunction(() =>
    Boolean(
      (window as typeof window & { releasePlayback?: () => void })
        .releasePlayback,
    ),
  );
  await page
    .getByRole("button", { name: copy.en.stopCamera, exact: true })
    .click();
  const before = await page.evaluate(
    () => (window as typeof window & { frameRequests: number }).frameRequests,
  );
  await page.evaluate(async () => {
    const state = window as typeof window & {
      releasePlayback: () => void;
      originalFrame: typeof requestAnimationFrame;
    };
    state.releasePlayback();
    await new Promise(state.originalFrame);
  });
  expect(
    await page.evaluate(
      () => (window as typeof window & { frameRequests: number }).frameRequests,
    ),
  ).toBe(before);
  expect(
    await page.evaluate(() =>
      (window as typeof window & { scannerStream: MediaStream }).scannerStream
        .getTracks()
        .every((track) => track.readyState === "ended"),
    ),
  ).toBe(true);
});

test("verification finishes its locked save before accepting another scanner action", async ({
  page,
}) => {
  await visit(page);
  await page.evaluate(() => {
    void navigator.locks.request("wasl-passport", async () => {
      await new Promise<void>((resolve) =>
        Object.assign(window, { releaseSave: resolve }),
      );
    });
  });
  await page.waitForFunction(() =>
    Boolean(
      (window as typeof window & { releaseSave?: () => void }).releaseSave,
    ),
  );
  await page.getByText(copy.en.pasteCode, { exact: true }).click();
  await page.locator("#qr-text").fill(await generateHandshake("dabbas"));
  await page.getByRole("button", { name: copy.en.verify, exact: true }).click();
  await expect(page.locator(".scanner-feedback")).toHaveText(
    copy.en.scannerVerifying,
  );
  await expect(
    page.getByRole("button", { name: copy.en.verify, exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: copy.en.camera, exact: true }),
  ).toBeDisabled();
  await expect(page.locator("#qr-upload")).toBeDisabled();
  await expect(
    page.getByRole("button", { name: copy.en.cancelScan, exact: true }),
  ).toHaveCount(0);
  await page.evaluate(() =>
    (window as typeof window & { releaseSave: () => void }).releaseSave(),
  );
  await expect(page.locator("article.certificate")).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: copy.en.camera, exact: true }),
  ).toBeEnabled();
});

test("a camera-frame decoding error releases media without an uncaught exception", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await visit(page);
  await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 400;
    canvas.getContext("2d")!.fillRect(0, 0, 400, 400);
    const stream = canvas.captureStream(10);
    Object.assign(window, { scannerStream: stream });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => stream,
    });
    CanvasRenderingContext2D.prototype.getImageData = () => {
      throw new Error("frame unavailable");
    };
  });
  await page.getByRole("button", { name: copy.en.camera, exact: true }).click();
  await expect(page.locator(".scanner").getByRole("alert")).toHaveText(
    copy.en.cameraError,
  );
  expect(
    await page.evaluate(() =>
      (window as typeof window & { scannerStream: MediaStream }).scannerStream
        .getTracks()
        .every((track) => track.readyState === "ended"),
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
