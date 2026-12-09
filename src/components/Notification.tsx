import { useEffect, useRef } from "react";
import { copy, type Lang } from "../lib/i18n";

const tones = {
  success: "success",
  youthSuccess: "success",
  certificateValid: "success",
  resetDone: "info",
  duplicate: "info",
  expired: "error",
  scanError: "error",
  certificateInvalid: "error",
  storageError: "error",
} as const;
export type NoticeKey = keyof typeof tones;
export type Notice = { key: NoticeKey; id: number; saveFailure: boolean };

export function Notification({
  notice,
  lang,
  onDismiss,
}: {
  notice: Notice | null;
  lang: Lang;
  onDismiss: () => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (notice && !document.querySelector(":modal"))
      element.current?.scrollIntoView({
        block: "nearest",
        behavior: "instant",
      });
  }, [notice]);
  const tone = notice?.saveFailure
    ? "error"
    : notice
      ? tones[notice.key]
      : null;
  const banner = notice && (
    <div
      ref={element}
      className="notification"
      data-notice={notice.key}
      data-tone={tone}
    >
      <span key={notice.id}>
        {copy[lang][notice.key]}
        {notice.saveFailure && notice.key !== "storageError" && (
          <span className="notification-save-failure">
            {copy[lang].storageError}
          </span>
        )}
      </span>
      <button
        className="text-button"
        aria-label={copy[lang].dismissMessage}
        onClick={() => {
          onDismiss();
          document.getElementById("main")?.focus({ preventScroll: true });
        }}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
  return (
    <>
      <div
        className="notification-region"
        aria-live="polite"
        aria-atomic="true"
      >
        {tone !== "error" ? banner : null}
      </div>
      <div
        className="notification-region"
        aria-live="assertive"
        aria-atomic="true"
      >
        {tone === "error" ? banner : null}
      </div>
    </>
  );
}
