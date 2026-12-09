import { useEffect, useMemo, useRef, useState } from "react";
import { copy, type Lang } from "./lib/i18n";
import { producers, initialCounts } from "./lib/data";
import {
  resetPassport,
  readPassport,
  updatePassport,
  addCertificate,
} from "./lib/storage";
import {
  generateHandshake,
  verifyHandshake,
  mintCertificate,
  tamperHandshake,
  readCertificateUri,
  verifyCertificate,
} from "./lib/crypto-handshake";
import { balance, type Zone } from "./lib/load-balancer";
import { LiwaShowcase } from "./components/LiwaShowcase";
import { AlSaduDivider } from "./components/AlSaduDivider";
import { Community, type DirectoryFilters } from "./components/Community";
import { finishChallenge } from "./lib/progression";
import type { Passport as PassportData, Certificate } from "./lib/schemas";
import { Scanner } from "./components/Scanner";
import { Passport } from "./components/Passport";
import { Host } from "./components/Host";
import { OasisMap } from "./components/Map";
import { Youth, type YouthResult } from "./components/Youth";
import { Impact } from "./components/Impact";
import {
  Notification,
  type Notice,
  type NoticeKey,
} from "./components/Notification";
import { readRoute, routeHref, type View } from "./lib/navigation";
import { ResetPassportDialog } from "./components/ResetPassportDialog";
import { OfflineStatus } from "./components/OfflineStatus";
function initialLanguage(): Lang {
  try {
    return localStorage.getItem("wasl-lang") === "ar" ? "ar" : "en";
  } catch {
    return "en";
  }
}
function retainSaveFailure(notice: Notice | null): Notice | null {
  return notice?.saveFailure ? { ...notice, key: "storageError" } : null;
}
export default function App() {
  const [lang, setLang] = useState<Lang>(initialLanguage);
  const t = copy[lang];
  const [route, setRoute] = useState(() => readRoute(location.hash));
  const { view, hostId } = route;
  const previousView = useRef(view);
  const [passport, setPassport] = useState(readPassport);
  const [surge, setSurge] = useState(false);
  const [selectedZone, setSelectedZone] = useState<Zone>("mezairaa");
  const counts = useMemo(() => {
    const current = {
      ...initialCounts,
      moreeb: surge ? 95 : initialCounts.moreeb,
    };
    for (const event of passport.events)
      if (event.type === "checkin") current[event.zone]++;
    return current;
  }, [passport.events, surge]);
  const [simulation, setSimulation] = useState(false);
  const [network, setNetwork] = useState(navigator.onLine);
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeId = useRef(0);
  const [directoryFilters, setDirectoryFilters] = useState<DirectoryFilters>({
    query: "",
    category: "all",
  });
  const [scanning, setScanning] = useState(false);
  const [youth, setYouth] = useState<string | null>(null);
  const [demoQr, setDemoQr] = useState("");
  const [resetting, setResetting] = useState(false);
  const resetInProgress = useRef(false);
  const demoRequest = useRef(0);
  const [scannerEpoch, setScannerEpoch] = useState(0);
  const scanQueue = useRef(Promise.resolve());
  const offline = simulation || !network;
  const traffic = balance(counts);
  useEffect(() => {
    const restore = () => {
      setRoute((previous) => readRoute(location.hash, previous.hostId));
      setScanning(false);
      setYouth(null);
      setNotice(retainSaveFailure);
    };
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
    };
  }, []);
  useEffect(() => {
    const producer =
      view === "host"
        ? producers.find((p) => p.id === hostId)!.name[lang]
        : t[view];
    const title = `${producer} · ${t.siteTitle}`;
    const description = {
      explore: t.metaExplore,
      passport: t.metaPassport,
      host: `${producer} — ${t.metaHost}`,
      impact: t.metaImpact,
    }[view];
    document.title = title;
    for (const [selector, content] of Object.entries({
      'meta[name="description"]': description,
      'meta[property="og:title"]': title,
      'meta[property="og:description"]': description,
      'meta[property="og:locale"]': lang === "ar" ? "ar_AE" : "en_US",
      'meta[property="og:locale:alternate"]': lang === "ar" ? "en_US" : "ar_AE",
      'meta[name="twitter:title"]': title,
      'meta[name="twitter:description"]': description,
    }))
      document.querySelector(selector)?.setAttribute("content", content);
    if (previousView.current !== view) {
      document.getElementById("main")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
      previousView.current = view;
    }
  }, [view, hostId, lang, t]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem("wasl-lang", lang);
    } catch {
      /* Language still switches if storage is disabled. */
    }
  }, [lang]);
  useEffect(() => {
    const update = () => setNetwork(navigator.onLine);
    const sync = (event: StorageEvent) => {
      if (event.key === "wasl-passport") setPassport(readPassport());
    };
    window.addEventListener("storage", sync);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  function clearSaveFailure() {
    setNotice((current) =>
      current?.key === "storageError"
        ? null
        : current?.saveFailure
          ? { ...current, saveFailure: false }
          : current,
    );
  }
  function notify(key: NoticeKey, scope = routeHref(view, hostId)) {
    const currentRoute = readRoute(location.hash, hostId);
    if (
      key !== "storageError" &&
      scope !== routeHref(currentRoute.view, currentRoute.hostId)
    )
      return;
    const next = { key, id: ++noticeId.current };
    setNotice((current) => ({
      ...next,
      saveFailure: key === "storageError" || current?.saveFailure === true,
    }));
  }
  async function persist(change: (current: PassportData) => PassportData) {
    try {
      const result = await updatePassport(change);
      setPassport(result.next);
      clearSaveFailure();
      return result;
    } catch {
      notify("storageError");
      return null;
    }
  }
  function scan(uri: string): Promise<void> {
    if (resetInProgress.current) return Promise.resolve();
    const result = scanQueue.current.then(async () => {
      try {
        if (uri.startsWith("wasl://certificate/")) {
          const valid = await verifyCertificate(readCertificateUri(uri));
          if (!resetInProgress.current)
            notify(valid ? "certificateValid" : "certificateInvalid");
          return;
        }
        const h = await verifyHandshake(uri);
        const p = producers.find((p) => p.id === h.producerId)!;
        const c = await mintCertificate(
          h,
          traffic.find((z) => z.zone === p.zone)!.multiplier,
        );
        const saved = await persist((current) => addCertificate(current, c));
        if (!saved) return;
        if (resetInProgress.current) return;
        if (saved.next === saved.previous) {
          notify("duplicate");
          return;
        }
        navigate("passport");
        notify("success", routeHref("passport"));
        setScanning(false);
        if (p.category === "youth") setYouth(p.id);
      } catch (e) {
        if (resetInProgress.current) return;
        notify(
          e instanceof Error && e.message === "expired"
            ? "expired"
            : "scanError",
        );
      }
    });
    scanQueue.current = result.catch(() => {});
    return result;
  }
  function reorder(c: Certificate) {
    void persist((current) => ({
      ...current,
      events: [
        ...current.events,
        {
          type: "reorder",
          producerId: c.producerId,
          zone: c.zone,
          timestamp: new Date().toISOString(),
          value: 1,
        },
      ],
    }));
  }
  async function completeYouth(
    answer: string,
    started: number,
  ): Promise<YouthResult> {
    try {
      // Validate against the latest passport inside the cross-tab lock.
      const saved = await updatePassport((current) =>
        finishChallenge(current, youth!, answer, started),
      );
      setPassport(saved.next);
      clearSaveFailure();
      setYouth(null);
      if (!resetInProgress.current) notify("youthSuccess");
      return "success";
    } catch (error) {
      if (error instanceof Error && error.message === "challenge")
        return "invalid";
      notify("storageError");
      return "storage";
    }
  }
  async function demo(kind: "valid" | "expired" | "tampered") {
    if (resetInProgress.current) return;
    const request = ++demoRequest.current;
    try {
      let uri = await generateHandshake(
        "dabbas",
        kind === "expired" ? Date.now() - 90000 : Date.now(),
      );
      if (kind === "tampered") uri = await tamperHandshake(uri);
      if (request !== demoRequest.current || resetInProgress.current) return;
      if (kind === "valid") {
        const { default: QRCode } = await import("qrcode");
        const image = await QRCode.toDataURL(uri, { width: 360, margin: 2 });
        if (request === demoRequest.current && !resetInProgress.current)
          setDemoQr(image);
      } else await scan(uri);
    } catch {
      if (request === demoRequest.current && !resetInProgress.current)
        notify("scanError");
    }
  }
  async function reset() {
    if (resetInProgress.current) return false;
    resetInProgress.current = true;
    demoRequest.current++;
    setScanning(false);
    setScannerEpoch((value) => value + 1);
    try {
      await scanQueue.current;
      setPassport(await resetPassport());
      clearSaveFailure();
      setSurge(false);
      setSimulation(false);
      setDemoQr("");
      setYouth(null);
      notify("resetDone");
      return true;
    } catch {
      notify("storageError");
      return false;
    } finally {
      resetInProgress.current = false;
    }
  }
  function navigate(next: View, id = hostId) {
    const href = routeHref(next, id);
    if (location.hash !== href) {
      history.pushState(null, "", href);
      setNotice(retainSaveFailure);
    }
    setRoute((previous) => readRoute(href, previous.hostId));
    setScanning(false);
    setYouth(null);
  }
  function follow(event: React.MouseEvent<HTMLAnchorElement>, next: View) {
    if (
      event.button ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    navigate(next);
  }
  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        {t.skip}
      </a>
      <header className="site-header">
        <a
          className="brand"
          href={routeHref("explore")}
          onClick={(event) => follow(event, "explore")}
          aria-label="Wasl · وصل"
        >
          <span className="brand-mark">و</span>
          <span>
            {t.brand}
            <small>AL DHAFRA · الظفرة</small>
          </span>
        </a>
        <nav aria-label={lang === "ar" ? "التنقّل الرئيسي" : "Main navigation"}>
          {(["explore", "passport", "host", "impact"] as View[]).map((v) => (
            <a
              key={v}
              href={routeHref(v, hostId)}
              className={view === v ? "active" : ""}
              aria-current={view === v ? "page" : undefined}
              onClick={(event) => follow(event, v)}
            >
              {t[v]}
              {v === "passport" && passport.certificates.length > 0 && (
                <span className="nav-count">
                  {passport.certificates.length}
                </span>
              )}
            </a>
          ))}
        </nav>
        <button
          className="language"
          onClick={() => setLang(lang === "en" ? "ar" : "en")}
          lang={lang === "en" ? "ar" : "en"}
        >
          {t.language} <span aria-hidden="true">◎</span>
        </button>
      </header>
      <div className="status-bar">
        <span>
          <i className={`dot ${offline ? "busy" : "calm"}`} />
          {offline ? t.offline : t.online}
        </span>
        <OfflineStatus lang={lang} />
      </div>
      <main id="main" tabIndex={-1}>
        <Notification
          notice={notice}
          lang={lang}
          onDismiss={() => setNotice(null)}
        />
        {view === "explore" && (
          <>
            <section className="hero">
              <div className="hero-copy">
                <p className="eyebrow">{t.heroEyebrow}</p>
                <h1>{t.heroTitle}</h1>
                <p className="hero-description">{t.heroDescription}</p>
                <div className="actions">
                  <a href="#oasis-map" className="button">
                    {t.exploreCta}
                    <span aria-hidden="true">↗</span>
                  </a>
                  <button
                    className="secondary"
                    onClick={() => setScanning((s) => !s)}
                  >
                    {t.scanCta}
                  </button>
                </div>
                <p className="hero-foot">{t.scrollHint}</p>
              </div>
              <LiwaShowcase
                lang={lang}
                counts={counts}
                selected={selectedZone}
                surge={surge}
                onSurge={() => setSurge((value) => !value)}
                onZone={(zone) => {
                  setSelectedZone(zone);
                  requestAnimationFrame(() =>
                    document.getElementById("oasis-map")?.scrollIntoView({
                      behavior: window.matchMedia(
                        "(prefers-reduced-motion: reduce)",
                      ).matches
                        ? "instant"
                        : "smooth",
                      block: "start",
                    }),
                  );
                }}
              />
            </section>
            <AlSaduDivider />
            <div className="stat-strip">
              <div>
                <strong>10</strong>
                <span>{t.totalHosts}</span>
              </div>
              <div>
                <strong>05</strong>
                <span>{t.totalZones}</span>
              </div>
              <div>
                <span className="stat-symbol">◇</span>
                <span>{t.privacyLabel}</span>
              </div>
            </div>
            {scanning && <Scanner lang={lang} onScan={scan} />}
            <div id="oasis-map">
              <OasisMap
                lang={lang}
                counts={counts}
                selected={selectedZone}
                onZoneChange={setSelectedZone}
                offline={offline}
                onSelect={(id) => {
                  navigate("host", id);
                }}
              />
            </div>
            <Community
              lang={lang}
              counts={counts}
              filters={directoryFilters}
              onChange={setDirectoryFilters}
              onSelect={(id) => navigate("host", id)}
            />
          </>
        )}
        {view === "passport" && (
          <Passport
            key={scannerEpoch}
            lang={lang}
            passport={passport}
            onReorder={reorder}
            onYouth={setYouth}
            onScan={scan}
          />
        )}
        {view === "host" && (
          <Host
            id={hostId}
            onSelect={(id) => navigate("host", id)}
            lang={lang}
            onScan={scan}
            visits={
              passport.events.filter(
                (e) => e.type === "checkin" && e.producerId === hostId,
              ).length
            }
          />
        )}{" "}
        {view === "impact" && <Impact lang={lang} events={passport.events} />}{" "}
        {youth && (
          <Youth
            key={youth}
            id={youth}
            lang={lang}
            onComplete={completeYouth}
            onClose={() => setYouth(null)}
          />
        )}
      </main>
      <footer>
        <div className="footer-top">
          <div className="brand">{t.brand}</div>
          <p>{t.footer}</p>
          <span>{t.demoLabel}</span>
        </div>
        <details className="demo-panel">
          <summary>{t.demoPanel}</summary>
          <p>{t.demoDescription}</p>
          <div className="actions">
            <button onClick={() => setSurge(true)}>{t.surge}</button>
            <button
              className="secondary"
              onClick={() => {
                void demo("valid");
              }}
            >
              {t.validQr}
            </button>
            <button
              className="secondary"
              onClick={() => {
                void demo("expired");
              }}
            >
              {t.expiredQr}
            </button>
            <button
              className="secondary"
              onClick={() => {
                void demo("tampered");
              }}
            >
              {t.tamperedQr}
            </button>
            <label className="toggle">
              <input
                type="checkbox"
                checked={simulation}
                onChange={(e) => setSimulation(e.target.checked)}
              />
              {t.simulateOffline}
            </label>
            <button className="text-button" onClick={() => setResetting(true)}>
              {t.reset}
            </button>
          </div>
          {demoQr && (
            <img className="demo-qr" src={demoQr} alt={t.fixtureReady} />
          )}{" "}
        </details>
        <p className="fine-print">{t.demoDisclaimer}</p>
      </footer>
      {resetting && (
        <ResetPassportDialog
          lang={lang}
          onReset={reset}
          onClose={() => setResetting(false)}
        />
      )}
    </>
  );
}
