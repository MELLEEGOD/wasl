import { useCallback, useEffect, useRef, useState } from "react";
import { copy, type Lang } from "../lib/i18n";

type Playback =
  "ready" | "starting" | "playing" | "stopped" | "ended" | "error";

export function StoryAudio({ text, lang }: { text: string; lang: Lang }) {
  const t = copy[lang];
  const supported =
    "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  const [playback, setPlayback] = useState<Playback>("ready");
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const cancel = useCallback(() => {
    const current = utterance.current;
    if (!current) return;
    utterance.current = null;
    current.onstart = current.onend = current.onerror = null;
    window.speechSynthesis.cancel();
  }, []);
  useEffect(() => cancel, [cancel]);

  const busy = playback === "starting" || playback === "playing";
  function toggle() {
    if (utterance.current) {
      cancel();
      setPlayback("stopped");
      return;
    }
    if (!supported) return;
    try {
      const speech = new SpeechSynthesisUtterance(text);
      speech.lang = lang === "ar" ? "ar-AE" : "en";
      utterance.current = speech;
      speech.onstart = () => {
        if (utterance.current === speech) setPlayback("playing");
      };
      speech.onend = () => {
        if (utterance.current !== speech) return;
        utterance.current = null;
        setPlayback("ended");
      };
      speech.onerror = () => {
        if (utterance.current !== speech) return;
        utterance.current = null;
        setPlayback("error");
      };
      setPlayback("starting");
      window.speechSynthesis.speak(speech);
    } catch {
      cancel();
      setPlayback("error");
    }
  }
  const feedback = !supported
    ? t.audioUnavailable
    : {
        ready: t.audioReady,
        starting: t.audioStarting,
        playing: t.audioPlaying,
        stopped: t.audioStopped,
        ended: t.audioEnded,
        error: t.audioError,
      }[playback];

  return (
    <div className="story-audio">
      <button
        type="button"
        className="secondary"
        disabled={!supported}
        onClick={toggle}
        aria-describedby="story-audio-status"
      >
        {busy ? t.audioStop : t.listen}
      </button>
      <p id="story-audio-status" role="status">
        {feedback}
      </p>
    </div>
  );
}
