import { copy, type Lang } from "../lib/i18n";
import { producers, zoneNames } from "../lib/data";
import { balance, type Zone } from "../lib/load-balancer";
import { findCommunity } from "../lib/directory";
import { CategoryArt } from "./CategoryArt";
import { useRef } from "react";

export type DirectoryFilters = { query: string; category: string };

export function Community({
  lang,
  counts,
  filters,
  onChange,
  onSelect,
}: {
  lang: Lang;
  counts: Record<Zone, number>;
  filters: DirectoryFilters;
  onChange: (filters: DirectoryFilters) => void;
  onSelect: (id: string) => void;
}) {
  const t = copy[lang];
  const search = useRef<HTMLInputElement>(null);
  const traffic = balance(counts);
  const matches = findCommunity(filters.query, filters.category);
  const number = new Intl.NumberFormat(lang === "ar" ? "ar-u-nu-arab" : "en");
  function reset() {
    onChange({ query: "", category: "all" });
    search.current?.focus({ preventScroll: true });
  }
  return (
    <section className="community" aria-labelledby="community-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t.producersEyebrow}</p>
          <h2 id="community-title">{t.producersTitle}</h2>
          <p>{t.producersDescription}</p>
        </div>
      </div>
      <div className="directory-controls">
        <label className="directory-search" htmlFor="community-search">
          {t.searchCommunity}
          <input
            ref={search}
            id="community-search"
            type="search"
            value={filters.query}
            maxLength={120}
            aria-describedby="community-search-hint community-results"
            onChange={(event) =>
              onChange({ ...filters, query: event.target.value })
            }
          />
        </label>
        <label className="filter-label">
          {t.filter}
          <select
            value={filters.category}
            onChange={(event) =>
              onChange({ ...filters, category: event.target.value })
            }
          >
            {(["all", "dates", "honey", "craft", "youth"] as const).map(
              (category) => (
                <option key={category} value={category}>
                  {t[category]}
                </option>
              ),
            )}
          </select>
        </label>
      </div>
      <p className="directory-hint" id="community-search-hint">
        {t.communitySearchHint}
      </p>
      <div className="directory-summary">
        <p id="community-results" aria-live="polite" aria-atomic="true">
          {t.communityResults} ·{" "}
          <bdi>
            {number.format(matches.length)} / {number.format(producers.length)}
          </bdi>
        </p>
        {(filters.query || filters.category !== "all") && (
          <button className="text-button" onClick={reset}>
            {t.resetCommunity}
          </button>
        )}
      </div>
      {matches.length === 0 && (
        <div className="directory-empty">
          <h3>{t.noCommunityMatches}</h3>
          <p>{t.communitySearchRecovery}</p>
        </div>
      )}
      <div className="card-grid">
        {matches.map((producer) => {
          const zone = traffic.find((zone) => zone.zone === producer.zone)!;
          return (
            <article
              className={`producer-card ${producer.category}`}
              key={producer.id}
            >
              <div className="producer-art" aria-hidden="true">
                <CategoryArt category={producer.category} />
                <small>
                  {zone.multiplier > 1
                    ? `${zone.multiplier.toFixed(1)}× ${t.oasisBoost}`
                    : t[producer.category]}
                </small>
              </div>
              <div className="producer-content">
                <p className="eyebrow">{zoneNames[producer.zone][lang]}</p>
                <span className="category-badge">
                  {producer.id === "sadu" ? t.saduCraft : t[producer.category]}
                </span>
                <h3>{producer.name[lang]}</h3>
                <p>{producer.story[lang]}</p>
                {zone.multiplier > 1 && (
                  <span className="detour">↗ {t.boosted}</span>
                )}
                <button
                  className="text-button"
                  onClick={() => onSelect(producer.id)}
                >
                  {t.meetHost} <span aria-hidden="true">↗</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
