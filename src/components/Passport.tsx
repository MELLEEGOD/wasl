import { useState } from "react";
import { producers, zoneNames } from "../lib/data";
import { copy, type Lang } from "../lib/i18n";
import type { Certificate, Passport as PassportData } from "../lib/schemas";
import { tier, returnPassYear } from "../lib/progression";
import { AlSaduDivider } from "./AlSaduDivider";
import { Scanner } from "./Scanner";
import { routeHref } from "../lib/navigation";
import { CertificateActions } from "./CertificateActions";
import { Modal } from "./Modal";
export function Passport({
  lang,
  passport,
  onReorder,
  onYouth,
  onScan,
}: {
  lang: Lang;
  passport: PassportData;
  onReorder: (c: Certificate) => void;
  onYouth: (id: string) => void;
  onScan: (uri: string) => Promise<void>;
}) {
  const t = copy[lang];
  const [inquiry, setInquiry] = useState<Certificate | null>(null);
  function closeInquiry() {
    setInquiry(null);
  }
  const [city, setCity] = useState("abudhabi");
  const points =
    passport.certificates.reduce(
      (sum, c) => sum + Math.round(c.multiplier * 100),
      0,
    ) +
    passport.events.filter((e) => e.type === "youth").length * 50;
  const message = inquiry
    ? `${t.orderMessage} ${producers.find((p) => p.id === inquiry.producerId)!.name[lang]} · ${inquiry.batch} · ${city === "dubai" ? t.dubai : t.abudhabi}`
    : "";
  return (
    <section className="passport-page">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t.yourJourney}</p>
          <h1>{t.passport}</h1>
        </div>
        <span className="badge">
          {t[tier(passport)]} · {points} {t.points}
        </span>
      </div>
      {returnPassYear(passport) && (
        <div className="return-pass">
          <span>✦</span>
          <div>
            <h2>{t.returnPass}</h2>
            <p>
              {t.returnDescription} {returnPassYear(passport)}
            </p>
          </div>
        </div>
      )}
      <div
        className={`passport-intake ${!passport.certificates.length ? "is-empty" : ""}`}
      >
        <Scanner lang={lang} onScan={onScan} />
        {!passport.certificates.length && (
          <div className="passport-intro">
            <h2>{t.emptyPassport}</h2>
            <p>{t.emptyDescription}</p>
            <a className="text-button" href={routeHref("explore")}>
              {t.findHost} <span aria-hidden="true">↗</span>
            </a>
            <AlSaduDivider />
          </div>
        )}
      </div>
      {passport.certificates.length > 0 && (
        <div className="section-heading passport-collection-heading">
          <h2>{t.savedConnections}</h2>
        </div>
      )}
      <div className="card-grid">
        {passport.certificates.map((c) => {
          const p = producers.find((p) => p.id === c.producerId);
          if (!p) return null;
          return (
            <article className="certificate panel" key={c.id}>
              <AlSaduDivider />
              <div className="folio-header">
                <span>{t.passportFolio}</span>
                <bdi>№ {c.id.slice(0, 8).toUpperCase()}</bdi>
              </div>
              <p className="eyebrow">
                {t.originTitle} · {c.multiplier.toFixed(1)}×
              </p>
              <h3>{p.name[lang]}</h3>
              <p>{p.story[lang]}</p>
              <p>
                {zoneNames[c.zone][lang]} ·{" "}
                <time dateTime={c.timestamp}>
                  {new Date(c.timestamp).toLocaleDateString(lang)}
                </time>
              </p>
              <p>
                {t.batch}: <code>{c.batch}</code> · {t.harvest}: {p.harvest}
              </p>
              <p>
                {t.coordinates}:{" "}
                <bdi>
                  {p.lat}, {p.lng}
                </bdi>
              </p>
              <div className="passport-stamp">
                <span
                  className="stamp-calligraphy"
                  lang="ar"
                  aria-hidden="true"
                >
                  وَصْل
                </span>
                <span className="seal">{t.demoSeal}</span>
                <span className="stamp-caption">{t.originStamp}</span>
              </div>
              <details>
                <summary>{t.provenanceHash}</summary>
                <code className="hash">{c.digest}</code>
              </details>
              <CertificateActions
                key={lang}
                certificate={c}
                lang={lang}
                onInquiry={() => setInquiry(c)}
                onYouth={
                  p.category === "youth" ? () => onYouth(p.id) : undefined
                }
              />
            </article>
          );
        })}
      </div>
      {inquiry && (
        <Modal
          title={t.deliveryInquiry}
          titleId="inquiry-title"
          lang={lang}
          onClose={closeInquiry}
        >
          <label htmlFor="city">{t.deliveryCity}</label>
          <select
            id="city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          >
            <option value="abudhabi">{t.abudhabi}</option>
            <option value="dubai">{t.dubai}</option>
          </select>
          <p>{message}</p>
          <p className="notice">{t.demoPhone}</p>
          <a
            className="button"
            href={`https://wa.me/${producers.find((p) => p.id === inquiry.producerId)!.phone}?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onReorder(inquiry)}
          >
            {t.openWhatsApp}
          </a>
          <p>{t.whatsAppNetwork}</p>
        </Modal>
      )}
    </section>
  );
}
