import { useLayoutEffect, useRef, useState } from "react";
import { copy, type Lang } from "../lib/i18n";
import { Modal } from "./Modal";

export function ResetPassportDialog({
  lang,
  onReset,
  onClose,
}: {
  lang: Lang;
  onReset: () => Promise<boolean>;
  onClose: () => void;
}) {
  const t = copy[lang];
  const [phase, setPhase] = useState<"confirm" | "pending" | "complete">(
    "confirm",
  );
  const [error, setError] = useState(false);
  const submitting = useRef(false);
  const failure = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (error) failure.current?.focus({ preventScroll: true });
  }, [error]);
  async function reset() {
    if (submitting.current) return;
    submitting.current = true;
    setPhase("pending");
    setError(false);
    try {
      if (await onReset()) setPhase("complete");
      else {
        setPhase("confirm");
        setError(true);
      }
    } catch {
      setPhase("confirm");
      setError(true);
    } finally {
      submitting.current = false;
    }
  }
  return (
    <Modal
      title={phase === "complete" ? t.resetDone : t.resetConfirm}
      titleId="reset-title"
      className="reset-dialog"
      lang={lang}
      dismissible={phase !== "pending"}
      onClose={() => {
        if (!submitting.current) onClose();
      }}
    >
      {phase !== "complete" && (
        <>
          <p>{t.resetDescription}</p>
          <ul className="reset-scope">
            <li>{t.resetCertificates}</li>
            <li>{t.resetHistory}</li>
            <li>{t.resetDemoSettings}</li>
          </ul>
          <p className="reset-warning">{t.resetWarning}</p>
        </>
      )}
      <p className="reset-feedback" role="status" aria-atomic="true">
        {phase === "pending"
          ? t.resetPending
          : phase === "complete"
            ? t.resetCompleted
            : ""}
      </p>
      {error && (
        <p ref={failure} tabIndex={-1} role="alert">
          {t.resetError}
        </p>
      )}
      {phase === "complete" ? (
        <button autoFocus onClick={onClose}>
          {t.resetFinished}
        </button>
      ) : (
        <div className="actions">
          <button
            className="secondary"
            disabled={phase === "pending"}
            onClick={onClose}
          >
            {t.resetNo}
          </button>
          <button
            className="reset-destructive"
            disabled={phase === "pending"}
            onClick={() => {
              void reset();
            }}
          >
            {phase === "pending" ? t.resetWorking : t.resetYes}
          </button>
        </div>
      )}
    </Modal>
  );
}
