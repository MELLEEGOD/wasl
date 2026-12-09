import { useEffect, useRef, useState } from "react";
import { copy, type Lang } from "../lib/i18n";
type Phase =
  "idle" | "opening" | "camera" | "reading" | "verifying" | "cancelled";
type ScanError =
  | "cameraError"
  | "imageTooLarge"
  | "imageUnreadable"
  | "imageNoQr"
  | "decoderUnavailable"
  | "scanError";
export function Scanner({
  lang,
  onScan,
}: {
  lang: Lang;
  onScan: (uri: string) => Promise<void>;
}) {
  const t = copy[lang];
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const frame = useRef(0);
  const active = useRef(true);
  const requestVersion = useRef(0);
  const verifying = useRef(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<ScanError | null>(null);
  const [uri, setUri] = useState("");
  const camera = phase === "camera";
  const cancellable = phase === "opening" || phase === "reading" || camera;
  function current(version: number) {
    return active.current && version === requestVersion.current;
  }
  function stopMedia() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    cancelAnimationFrame(frame.current);
    if (video.current) {
      video.current.pause();
      video.current.srcObject = null;
    }
  }
  function begin(next: Phase) {
    const version = ++requestVersion.current;
    stopMedia();
    setPhase(next);
    setError(null);
    return version;
  }
  function cancel() {
    begin("cancelled");
  }
  function fail(reason: ScanError, version: number) {
    if (!current(version)) return;
    begin("idle");
    setError(reason);
  }
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      requestVersion.current++;
      stopMedia();
    };
  }, []);
  function decode(
    source: CanvasImageSource,
    width: number,
    height: number,
    jsQR: typeof import("jsqr").default,
  ) {
    const surface = (canvas.current ??= document.createElement("canvas"));
    const ratio = Math.min(1, 1400 / Math.max(width, height));
    const scaledWidth = Math.max(1, Math.round(width * ratio));
    const scaledHeight = Math.max(1, Math.round(height * ratio));
    if (surface.width !== scaledWidth) surface.width = scaledWidth;
    if (surface.height !== scaledHeight) surface.height = scaledHeight;
    const ctx = surface.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, surface.width, surface.height);
    const data = ctx.getImageData(0, 0, surface.width, surface.height);
    return jsQR(data.data, data.width, data.height)?.data;
  }
  async function submit(value: string, version: number) {
    if (!current(version) || verifying.current) return;
    verifying.current = true;
    stopMedia();
    setPhase("verifying");
    try {
      await onScan(value);
    } catch {
      if (current(version)) setError("scanError");
    } finally {
      verifying.current = false;
      if (current(version)) setPhase("idle");
    }
  }
  async function start() {
    if (verifying.current) return;
    const version = begin("opening");
    let failure: ScanError = "decoderUnavailable";
    try {
      const { default: jsQR } = await import("jsqr");
      if (!current(version)) return;
      failure = "cameraError";
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!current(version)) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      setPhase("camera");
      const v = video.current!;
      v.srcObject = media;
      await v.play();
      if (!current(version)) return;
      const tick = () => {
        if (!current(version)) return;
        try {
          if (v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
            const result = decode(v, v.videoWidth, v.videoHeight, jsQR);
            if (result) {
              void submit(result, version);
              return;
            }
          }
          frame.current = requestAnimationFrame(tick);
        } catch {
          fail("cameraError", version);
        }
      };
      tick();
    } catch {
      fail(failure, version);
    }
  }
  async function upload(file?: File) {
    if (!file || verifying.current) return;
    const version = begin("reading");
    if (file.size > 12000000) {
      fail("imageTooLarge", version);
      return;
    }
    let failure: ScanError = "imageUnreadable";
    try {
      const img = await createImageBitmap(file);
      try {
        if (!current(version)) return;
        failure = "decoderUnavailable";
        const { default: jsQR } = await import("jsqr");
        if (!current(version)) return;
        failure = "imageUnreadable";
        const result = decode(img, img.width, img.height, jsQR);
        if (!result) {
          fail("imageNoQr", version);
          return;
        }
        await submit(result, version);
      } finally {
        img.close();
      }
    } catch {
      fail(failure, version);
    }
  }
  const feedback = {
    idle: "",
    opening: t.scannerOpening,
    camera: t.scannerAiming,
    reading: t.scannerReading,
    verifying: t.scannerVerifying,
    cancelled: t.scannerCancelled,
  }[phase];
  return (
    <section className="panel scanner">
      <h2>{t.scanTitle}</h2>
      <p>{t.scanDescription}</p>
      <video
        ref={video}
        muted
        playsInline
        hidden={!camera}
        aria-label={t.camera}
      />
      <div className="actions">
        <button
          disabled={phase === "verifying"}
          onClick={() => {
            if (cancellable) cancel();
            else void start();
          }}
        >
          {camera ? t.stopCamera : cancellable ? t.cancelScan : t.camera}
        </button>
        <input
          id="qr-upload"
          className="sr-only"
          type="file"
          accept="image/*"
          disabled={phase === "verifying"}
          aria-describedby="qr-upload-hint"
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <label className="button secondary" htmlFor="qr-upload">
          {t.upload}
        </label>
      </div>
      <p className="scanner-upload-hint" id="qr-upload-hint">
        {t.uploadHint}
      </p>
      <p className="scanner-feedback" aria-live="polite" aria-atomic="true">
        {feedback}
      </p>
      {error && <p role="alert">{t[error]}</p>}
      <details>
        <summary>{t.pasteCode}</summary>
        <label htmlFor="qr-text">{t.qrPayload}</label>
        <textarea
          id="qr-text"
          value={uri}
          onChange={(e) => setUri(e.target.value)}
          maxLength={12000}
        />
        <button
          disabled={!uri || phase === "verifying"}
          onClick={() => {
            if (!verifying.current) void submit(uri, begin("verifying"));
          }}
        >
          {t.verify}
        </button>
      </details>
    </section>
  );
}
