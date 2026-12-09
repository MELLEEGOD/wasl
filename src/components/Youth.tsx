import { useEffect, useRef, useState, type FormEvent } from "react";
import { producers } from "../lib/data";
import { copy, type Lang } from "../lib/i18n";
import { riddleIndex } from "../lib/progression";
import { Modal } from "./Modal";
import { StoryAudio } from "./StoryAudio";
export type YouthResult = "success" | "invalid" | "storage";
export function Youth({
  id,
  lang,
  onComplete,
  onClose,
}: {
  id: string;
  lang: Lang;
  onComplete: (answer: string, started: number) => Promise<YouthResult>;
  onClose: () => void;
}) {
  const t = copy[lang];
  const p = producers.find((p) => p.id === id)!;
  const story = `${p.story[lang]} ${t.heritageStory}`;
  const riddle = riddleIndex() === 0 ? t.riddlePalm : t.riddleSadu;
  const [started] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<"riddleError" | "storageError" | null>(
    null,
  );
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const active = useRef(true);
  const left = Math.max(0, Math.ceil((60000 - (now - started)) / 1000));
  useEffect(() => {
    active.current = true;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => {
      active.current = false;
      clearInterval(timer);
    };
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (left > 0 || !answer.trim() || submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await onComplete(answer, started);
      if (active.current && result !== "success")
        setError(result === "storage" ? "storageError" : "riddleError");
    } catch {
      if (active.current) setError("storageError");
    } finally {
      submitting.current = false;
      if (active.current) setPending(false);
    }
  }
  return (
    <Modal
      title={p.name[lang]}
      titleId="youth-title"
      lang={lang}
      onClose={onClose}
      className="youth"
    >
      <p className="eyebrow">{t.youthStory}</p>
      <p>{story}</p>
      <StoryAudio
        key={`${id}:${lang}:${riddle}`}
        text={`${story} ${riddle}`}
        lang={lang}
      />
      <p role="timer">
        {left ? `${t.storyTime}: ${left}${t.seconds}` : t.storyReady}
      </p>
      <p>{riddle}</p>
      <form onSubmit={submit}>
        <label htmlFor="riddle">{t.passphrase}</label>
        <input
          id="riddle"
          maxLength={120}
          disabled={pending}
          aria-invalid={error === "riddleError" || undefined}
          aria-describedby={error ? "riddle-error" : undefined}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
        />
        <button type="submit" disabled={left > 0 || !answer.trim() || pending}>
          {pending ? t.challengeSaving : t.completeChallenge}
        </button>
        <p className="challenge-feedback" aria-live="polite">
          {pending ? t.challengeSaving : ""}
        </p>
        {error && (
          <p id="riddle-error" role="alert">
            {t[error]}
          </p>
        )}
      </form>
    </Modal>
  );
}
