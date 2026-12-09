import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { copy, type Lang } from "../../src/lib/i18n";
import { producers } from "../../src/lib/data";
import { generateHandshake } from "../../src/lib/crypto-handshake";
import { riddleIndex } from "../../src/lib/progression";

declare global {
  interface Window {
    storySpeech: {
      cancellations: number;
      throwOnSpeak: boolean;
      utterances: {
        text: string;
        lang: string;
        start: () => void;
        end: () => void;
        error: () => void;
      }[];
    };
  }
}

async function installSpeech(page: Page) {
  // Deterministic platform events, never a claim of audible device playback.
  await page.addInitScript(() => {
    class Utterance {
      lang = "";
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      text: string;
      constructor(text: string) {
        this.text = text;
      }
    }
    window.storySpeech = {
      cancellations: 0,
      throwOnSpeak: false,
      utterances: [],
    };
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: Utterance,
    });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        speak(utterance: Utterance) {
          if (window.storySpeech.throwOnSpeak) throw new Error("voice denied");
          window.storySpeech.utterances.push({
            text: utterance.text,
            lang: utterance.lang,
            start: utterance.onstart!,
            end: utterance.onend!,
            error: utterance.onerror!,
          });
        },
        cancel() {
          window.storySpeech.cancellations++;
        },
      },
    });
  });
}

async function openStory(page: Page, lang: Lang) {
  await page.goto("/#/passport");
  if (lang === "ar")
    await page.getByRole("button", { name: "عربي", exact: false }).click();
  await page.getByText(copy[lang].pasteCode, { exact: true }).click();
  await page
    .locator("#qr-text")
    .fill(
      await generateHandshake("guide", await page.evaluate(() => Date.now())),
    );
  await page
    .getByRole("button", { name: copy[lang].verify, exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  return page.getByRole("dialog");
}

test("a Dubai day change cancels the old daily riddle without restarting narration", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-04T19:59:30Z") });
  await installSpeech(page);
  const dialog = await openStory(page, "en");
  await dialog
    .getByRole("button", { name: copy.en.listen, exact: true })
    .click();
  await page.evaluate(() => window.storySpeech.utterances[0].start());
  await expect(dialog.getByRole("status")).toHaveText(copy.en.audioPlaying);
  await page.clock.fastForward(31000);
  await expect(dialog.getByRole("status")).toHaveText(copy.en.audioReady);
  expect(await page.evaluate(() => window.storySpeech.cancellations)).toBe(1);
  expect(await page.evaluate(() => window.storySpeech.utterances.length)).toBe(
    1,
  );
  await expect(
    dialog.getByText(copy.en.riddleSadu, { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: copy.en.completeChallenge }),
  ).toBeDisabled();
  await dialog
    .getByRole("button", { name: copy.en.listen, exact: true })
    .click();
  await page.evaluate(() => {
    window.storySpeech.utterances[1].start();
    window.storySpeech.utterances[0].error();
  });
  await expect(dialog.getByRole("status")).toHaveText(copy.en.audioPlaying);
  expect(
    await page.evaluate(() => window.storySpeech.utterances[1].text),
  ).toContain(copy.en.riddleSadu);
});

for (const lang of ["en", "ar"] as const) {
  const t = copy[lang];
  test(`${lang}: full story audio, explicit stop, stale events, replay and close cleanup`, async ({
    page,
  }) => {
    await page.setViewportSize(
      lang === "ar"
        ? { width: 390, height: 844 }
        : { width: 1280, height: 800 },
    );
    await installSpeech(page);
    const dialog = await openStory(page, lang);
    const status = dialog.getByRole("status");
    const listen = dialog.getByRole("button", { name: t.listen, exact: true });
    await expect(status).toHaveText(t.audioReady);
    expect(
      await page.evaluate(() => window.storySpeech.utterances.length),
    ).toBe(0);
    await listen.click();
    await expect(status).toHaveText(t.audioStarting);
    const stop = dialog.getByRole("button", { name: t.audioStop, exact: true });
    await expect(stop).toBeFocused();
    const recorded = await page.evaluate(() => {
      const { text, lang } = window.storySpeech.utterances[0];
      return { text, lang, now: Date.now() };
    });
    const story = `${producers.find((p) => p.id === "guide")!.story[lang]} ${t.heritageStory}`;
    const riddle =
      riddleIndex(recorded.now) === 0 ? t.riddlePalm : t.riddleSadu;
    expect(recorded).toMatchObject({
      text: `${story} ${riddle}`,
      lang: lang === "ar" ? "ar-AE" : "en",
    });
    await stop.click();
    await expect(status).toHaveText(t.audioStopped);
    expect(await page.evaluate(() => window.storySpeech.cancellations)).toBe(1);
    await listen.click();
    await page.evaluate(() => {
      const [old, current] = window.storySpeech.utterances;
      current.start();
      old.error();
      old.end();
    });
    await expect(status).toHaveText(t.audioPlaying);
    await expect(
      dialog.getByRole("button", { name: t.completeChallenge }),
    ).toBeDisabled();
    await page.evaluate(() => document.fonts.ready);
    await stop.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/story-audio-${lang}.png` });
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      audit.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      ),
    ).toEqual([]);
    await page.evaluate(() => window.storySpeech.utterances[1].end());
    await expect(status).toHaveText(t.audioEnded);
    await expect(
      dialog.getByRole("button", { name: t.completeChallenge }),
    ).toBeDisabled();
    await listen.click();
    expect(
      await page.evaluate(() => window.storySpeech.utterances.length),
    ).toBe(3);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => window.storySpeech.cancellations)).toBe(2);
    await page
      .getByRole("button", { name: t.heritageChallenge, exact: true })
      .click();
    await page.evaluate(() => window.storySpeech.utterances[2].error());
    await expect(page.getByRole("dialog").getByRole("status")).toHaveText(
      t.audioReady,
    );
    expect(
      await page.evaluate(() => window.storySpeech.utterances.length),
    ).toBe(3);
  });

  test(`${lang}: voice rejection and asynchronous failure are recoverable`, async ({
    page,
  }) => {
    await installSpeech(page);
    const dialog = await openStory(page, lang);
    await page.evaluate(() => {
      window.storySpeech.throwOnSpeak = true;
    });
    const listen = dialog.getByRole("button", { name: t.listen, exact: true });
    await listen.click();
    await expect(dialog.getByRole("status")).toHaveText(t.audioError);
    await page.evaluate(() => {
      window.storySpeech.throwOnSpeak = false;
    });
    await listen.click();
    await page.evaluate(() => window.storySpeech.utterances[0].error());
    await expect(dialog.getByRole("status")).toHaveText(t.audioError);
    await listen.click();
    await page.evaluate(() => window.storySpeech.utterances[1].start());
    await expect(dialog.getByRole("status")).toHaveText(t.audioPlaying);
    await dialog
      .getByRole("button", { name: t.audioStop, exact: true })
      .click();
    await expect(dialog.getByRole("status")).toHaveText(t.audioStopped);
  });

  test(`${lang}: missing speech API retains the complete reading path`, async ({
    page,
  }) => {
    await page.addInitScript(
      (key) => {
        Reflect.deleteProperty(window, key);
        Reflect.deleteProperty(Window.prototype, key);
      },
      lang === "en" ? "speechSynthesis" : "SpeechSynthesisUtterance",
    );
    const dialog = await openStory(page, lang);
    await expect(
      dialog.getByRole("button", { name: t.listen, exact: true }),
    ).toBeDisabled();
    await expect(dialog.getByRole("status")).toHaveText(t.audioUnavailable);
    await expect(
      dialog.getByText(t.heritageStory, { exact: false }),
    ).toBeVisible();
    await expect(dialog.getByLabel(t.passphrase)).toBeEnabled();
  });
}
