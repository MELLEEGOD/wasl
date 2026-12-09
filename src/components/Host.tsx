import { useEffect, useRef, useState } from "react";
import { producers, zoneNames } from "../lib/data";
import { bucketAt, generateHandshake } from "../lib/crypto-handshake";
import type { Lang } from "../lib/i18n";
import { copy } from "../lib/i18n";
type HostCode =
  | { key: string; status: "ready"; uri: string; image: string }
  | { key: string; status: "error" };
export function Host({
  lang,
  onScan,
  visits,
  id,
  onSelect,
}: {
  lang: Lang;
  onScan: (uri: string) => Promise<void>;
  visits: number;
  id: string;
  onSelect: (id: string) => void;
}) {
  const t = copy[lang];
  const [now, setNow] = useState(Date.now());
  const [code, setCode] = useState<HostCode | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState(false);
  const submitting = useRef(false);
  const qrTitle = useRef<HTMLHeadingElement>(null);
  const p = producers.find((p) => p.id === id)!;
  const bucket = bucketAt(now);
  const generationKey = `${id}:${bucket}:${attempt}`;
  const current = code?.key === generationKey ? code : null;
  const ready = current?.status === "ready" ? current : null;
  const failed = current?.status === "error";
  const format = new Intl.NumberFormat(lang === "ar" ? "ar-u-nu-arab" : "en");
  const seconds = Math.ceil(30 - ((now / 1000) % 30));
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 250);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  useEffect(() => {
    let active = true;
    generateHandshake(id, bucket * 30000)
      .then(async (uri) => {
        const { default: QRCode } = await import("qrcode");
        const image = await QRCode.toDataURL(uri, {
          width: 360,
          margin: 4,
          errorCorrectionLevel: "M",
        });
        return { uri, image };
      })
      .then(({ uri, image }) => {
        if (active) {
          setNow(Date.now());
          setCode({ key: generationKey, status: "ready", uri, image });
        }
      })
      .catch(() => {
        if (active) {
          setNow(Date.now());
          setCode({ key: generationKey, status: "error" });
        }
      });
    return () => {
      active = false;
    };
  }, [id, bucket, generationKey]);
  async function simulate() {
    if (!ready || submitting.current) return;
    if (bucketAt(Date.now()) !== bucket) {
      setNow(Date.now());
      return;
    }
    submitting.current = true;
    setTesting(true);
    setTestError(false);
    try {
      await onScan(ready.uri);
    } catch {
      setTestError(true);
    } finally {
      submitting.current = false;
      setTesting(false);
    }
  }
  return (
    <section className="host-grid">
      <div className="terminal-banner">
        <span>{t.terminal}</span>
        <span
          className="live-label"
          data-state={ready ? "ready" : failed ? "error" : "preparing"}
          role="status"
          aria-atomic="true"
        >
          <i aria-hidden="true" />
          {ready
            ? t.hostCodeReady
            : failed
              ? t.hostCodeUnavailable
              : t.hostCodePreparing}
        </span>
      </div>
      <div className="host-information">
        <p className="eyebrow">{t.hostEyebrow}</p>
        <h1 className="page-title">{t.hostTitle}</h1>
        <p>{t.hostDescription}</p>
        <label htmlFor="host-profile">{t.selectHost}</label>
        <select
          id="host-profile"
          value={id}
          disabled={testing}
          onChange={(e) => onSelect(e.target.value)}
        >
          {producers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name[lang]}
            </option>
          ))}
        </select>
      </div>
      <div className="qr-panel">
        <h2 ref={qrTitle} tabIndex={-1} className="host-qr-title">
          {t.hostQrTitle}
        </h2>
        <p className="host-qr-identity">{p.name[lang]}</p>
        <p>{t.hostQrInstruction}</p>
        <div className="qr-orbit">
          <svg
            viewBox="0 0 400 400"
            className="segmented-ring"
            aria-hidden="true"
          >
            {Array.from({ length: 30 }, (_, i) => (
              <circle
                key={i}
                cx="200"
                cy="200"
                r="196"
                fill="none"
                stroke={ready && i < seconds ? "#E7B85E" : "#42645A"}
                strokeWidth="5"
                strokeDasharray="29 1203"
                transform={`rotate(${i * 12 - 90} 200 200)`}
              />
            ))}
          </svg>
          {ready ? (
            <img className="host-qr" src={ready.image} alt={t.liveQr} />
          ) : (
            <p className="host-qr-placeholder">
              {failed ? t.hostQrError : t.hostCodePreparing}
            </p>
          )}
        </div>
        {ready && (
          <div className="countdown" role="timer" aria-live="off">
            <span>{t.hostRefreshIn}</span>
            <strong>
              <bdi>{format.format(seconds)}</bdi>
              {t.seconds}
            </strong>
          </div>
        )}
        <p>{t.rotates}</p>
        {failed && (
          <button
            className="host-qr-retry"
            onClick={() => {
              setAttempt((value) => value + 1);
              qrTitle.current?.focus({ preventScroll: true });
            }}
          >
            {t.hostQrRetry}
          </button>
        )}
        <button
          disabled={!ready || testing}
          onClick={() => {
            void simulate();
          }}
        >
          {testing ? t.hostTesting : t.testVisit}
        </button>
        <p className="host-demo-hint">{t.hostDemoHint}</p>
        {testError && <p role="alert">{t.hostTestError}</p>}
      </div>
      <div className="panel host-profile">
        <h2>{p.name[lang]}</h2>
        <p>{zoneNames[p.zone][lang]}</p>
        <p>{p.story[lang]}</p>
        <code>{p.batch}</code>
        <p>
          {t.visits}: <strong>{format.format(visits)}</strong>
        </p>
      </div>
    </section>
  );
}
