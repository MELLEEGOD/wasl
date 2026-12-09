import { useEffect, useRef, useState } from "react";
import { copy, type Lang } from "../lib/i18n";

type Status =
  | "cachePending"
  | "installed"
  | "cacheFailed"
  | "cacheUnavailable"
  | "cacheUpdate";

export function OfflineStatus({ lang }: { lang: Lang }) {
  const t = copy[lang];
  const supported = import.meta.env.PROD && "serviceWorker" in navigator;
  const [status, setStatus] = useState<Status>("cachePending");
  const [attempt, setAttempt] = useState(0);
  const message = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!supported) return;
    const workers = navigator.serviceWorker;
    let registration: ServiceWorkerRegistration | undefined;
    let installing: ServiceWorker | null = null;
    let active = true;
    function refresh() {
      if (!active) return;
      if (workers.controller) {
        setStatus(registration?.waiting ? "cacheUpdate" : "installed");
      } else if (registration) {
        setStatus(
          (registration.installing &&
            registration.installing.state !== "redundant") ||
            registration.waiting ||
            registration.active
            ? "cachePending"
            : "cacheFailed",
        );
      }
    }
    function watchInstall() {
      installing?.removeEventListener("statechange", refresh);
      installing = registration?.installing ?? null;
      installing?.addEventListener("statechange", refresh);
      refresh();
    }
    workers.addEventListener("controllerchange", refresh);
    void workers
      .register("/sw.js")
      .then(async (result) => {
        if (!active) return;
        registration = result;
        registration.addEventListener("updatefound", watchInstall);
        watchInstall();
        if (attempt && !installing && !result.active) await result.update();
      })
      .catch(() => {
        if (active) setStatus(workers.controller ? "installed" : "cacheFailed");
      });
    return () => {
      active = false;
      workers.removeEventListener("controllerchange", refresh);
      registration?.removeEventListener("updatefound", watchInstall);
      installing?.removeEventListener("statechange", refresh);
    };
  }, [supported, attempt]);

  return (
    <div className="offline-status">
      <span ref={message} tabIndex={-1} aria-live="polite" aria-atomic="true">
        {t[supported ? status : "cacheUnavailable"]}
      </span>
      {supported && status === "cacheFailed" && (
        <button
          className="text-button"
          onClick={() => {
            message.current?.focus({ preventScroll: true });
            setStatus("cachePending");
            setAttempt((value) => value + 1);
          }}
        >
          {t.cacheRetry}
        </button>
      )}
    </div>
  );
}
