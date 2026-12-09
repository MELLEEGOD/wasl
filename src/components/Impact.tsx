import { copy, type Lang } from "../lib/i18n";
import { impact, exportCsv, exportJson } from "../lib/impact";
import { download } from "../lib/cards";
import type { LedgerEvent } from "../lib/schemas";
import { useState } from "react";
import { routeHref } from "../lib/navigation";
export function Impact({
  lang,
  events,
}: {
  lang: Lang;
  events: LedgerEvent[];
}) {
  const t = copy[lang];
  const m = impact(events);
  const numericLocale = lang === "ar" ? "ar-u-nu-arab" : "en";
  const number = new Intl.NumberFormat(numericLocale);
  const percent = new Intl.NumberFormat(numericLocale, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(m.redistributed / 100);
  const [exportNotice, setExportNotice] = useState<"started" | "error" | null>(
    null,
  );
  function exportData(format: "csv" | "json") {
    try {
      download(
        new Blob([format === "csv" ? exportCsv(events) : exportJson(events)], {
          type:
            format === "csv" ? "text/csv;charset=utf-8" : "application/json",
        }),
        `wasl-impact.${format}`,
      );
      setExportNotice("started");
    } catch {
      setExportNotice("error");
    }
  }
  return (
    <section className="impact-page">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t.impactEyebrow}</p>
          <h1 className="page-title">{t.impactTitle}</h1>
        </div>
        <span className="impact-scope">{t.impactScope}</span>
      </div>
      <p className="impact-introduction">{t.impactDescription}</p>
      <div className="impact-grid">
        <section
          className="impact-distribution"
          aria-labelledby="impact-distribution-title"
        >
          <h2 id="impact-distribution-title">{t.distributionTitle}</h2>
          {m.certificates > 0 ? (
            <>
              <p className="impact-percentage">
                <bdi>{percent}</bdi>
              </p>
              <p className="impact-ratio">
                <bdi>{number.format(m.offHubVisits)}</bdi> {t.outOf}{" "}
                <bdi>{number.format(m.certificates)}</bdi> {t.offHubSummary}
              </p>
              <div
                className="impact-share-bar"
                role="img"
                aria-label={`${t.redistributed}: ${number.format(m.offHubVisits)} / ${number.format(m.certificates)} (${percent})`}
              >
                <span style={{ width: `${m.redistributed}%` }} />
              </div>
              <dl className="impact-legend">
                <div>
                  <dt>{t.redistributed}</dt>
                  <dd>
                    <bdi>{number.format(m.offHubVisits)}</bdi>
                  </dd>
                </div>
                <div>
                  <dt>{t.moreebVisits}</dt>
                  <dd>
                    <bdi>{number.format(m.certificates - m.offHubVisits)}</bdi>
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <div className="impact-empty">
              <p className="impact-empty-title">{t.impactEmptyTitle}</p>
              <p>{t.impactEmptyDescription}</p>
              <a className="button" href={routeHref("passport")}>
                {t.recordFirstVisit}
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          )}
        </section>
        <dl className="impact-totals">
          {[
            [
              number.format(m.certificates),
              t.certificates,
              t.certificateMeaning,
            ],
            [number.format(m.reorders), t.reorders, t.inquiryMeaning],
            [number.format(m.youthCredits), t.youthCredits, t.creditMeaning],
            [
              new Intl.NumberFormat(numericLocale, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }).format(m.youthHours),
              t.youthHours,
              t.storyHoursMeaning,
            ],
          ].map(([value, label, meaning]) => (
            <div key={label}>
              <dt>
                <span>{label}</span>
                <small>{meaning}</small>
              </dt>
              <dd>
                <bdi>{value}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="impact-method">{t.impactCaveat}</p>
      <section className="impact-export" aria-labelledby="impact-export-title">
        <div>
          <h2 id="impact-export-title">{t.impactExportTitle}</h2>
          <p>{t.privacy}</p>
        </div>
        <div className="actions">
          <button
            className={m.certificates ? "" : "secondary"}
            onClick={() => exportData("csv")}
          >
            {t.exportCsv}
          </button>
          <button className="secondary" onClick={() => exportData("json")}>
            {t.exportJson}
          </button>
        </div>
      </section>
      <p
        className="impact-export-feedback"
        aria-live="polite"
        aria-atomic="true"
        role={exportNotice === "error" ? "alert" : undefined}
      >
        {exportNotice === "error"
          ? t.impactExportError
          : exportNotice === "started"
            ? t.impactExportStarted
            : ""}
      </p>
    </section>
  );
}
