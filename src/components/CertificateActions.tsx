import { useEffect, useRef, useState } from "react";
import { download, originCard } from "../lib/cards";
import { copy, type Lang } from "../lib/i18n";
import type { Certificate } from "../lib/schemas";

type Phase =
  | "idle"
  | "preparing"
  | "ready"
  | "sharing"
  | "downloaded"
  | "shared"
  | "notShared"
  | "fallback"
  | "error";

export function CertificateActions({
  certificate,
  lang,
  onInquiry,
  onYouth,
}: {
  certificate: Certificate;
  lang: Lang;
  onInquiry: () => void;
  onYouth?: () => void;
}) {
  const t = copy[lang];
  const [phase, setPhase] = useState<Phase>("idle");
  const [file, setFile] = useState<File | null>(null);
  const working = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const pending = phase === "preparing" || phase === "sharing";

  function save(card: File, fallback = false) {
    download(card, `wasl-${certificate.producerId}.png`);
    setPhase(fallback ? "fallback" : "downloaded");
  }
  function canShare(card: File) {
    return (
      typeof navigator.share === "function" &&
      navigator.canShare?.({ files: [card] })
    );
  }
  async function prepare(share = false) {
    if (working.current) return;
    working.current = true;
    setPhase("preparing");
    try {
      const card =
        file ??
        new File([await originCard(certificate, lang)], "wasl-origin.png", {
          type: "image/png",
        });
      if (!active.current) return;
      setFile(card);
      if (share && canShare(card)) setPhase("ready");
      else save(card, share);
    } catch {
      if (active.current) setPhase("error");
    } finally {
      working.current = false;
    }
  }
  async function share() {
    if (!file || working.current) return;
    working.current = true;
    setPhase("sharing");
    try {
      // The prepared file lets share run directly in this click's activation.
      if (canShare(file)) {
        await navigator.share({ files: [file], title: t.originTitle });
        if (active.current) setPhase("shared");
      } else save(file, true);
    } catch (error) {
      if (active.current)
        setPhase(
          error instanceof Error && error.name === "AbortError"
            ? "notShared"
            : "error",
        );
    } finally {
      working.current = false;
    }
  }
  const feedback = {
    idle: "",
    preparing: t.cardPreparing,
    ready: t.cardReady,
    sharing: t.cardSharing,
    downloaded: t.cardDownloaded,
    shared: t.cardShared,
    notShared: t.cardNotShared,
    fallback: t.cardShareFallback,
    error: t.downloadError,
  }[phase];
  return (
    <div className="certificate-actions">
      <div className="actions">
        <button onClick={onInquiry}>{t.reorder}</button>
        <button
          className="secondary"
          disabled={pending}
          onClick={() => {
            void prepare();
          }}
        >
          {t.giftCard}
        </button>
        <button
          className="text-button"
          disabled={pending}
          onClick={() => {
            if (file) void share();
            else void prepare(true);
          }}
        >
          {file ? t.share : t.prepareShare}
        </button>
        {onYouth && (
          <button className="secondary" onClick={onYouth}>
            {t.heritageChallenge}
          </button>
        )}
      </div>
      <p
        className="card-feedback"
        role={phase === "error" ? "alert" : undefined}
        aria-live={phase === "error" ? "assertive" : "polite"}
        aria-atomic="true"
      >
        {feedback}
      </p>
    </div>
  );
}
