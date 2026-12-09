import { useEffect, useState } from "react";
import { balance, type Zone } from "../lib/load-balancer";
import { zoneNames, zoneShortNames } from "../lib/data";
import { sha256 } from "../lib/crypto-handshake";
import { copy, type Lang } from "../lib/i18n";
import { AlSaduDivider } from "./AlSaduDivider";

const nodes: { zone: Zone; x: number; y: number; labelY: number }[] = [
  { zone: "qutuf", x: 70, y: 149, labelY: 190 },
  { zone: "mezairaa", x: 190, y: 94, labelY: 50 },
  { zone: "moreeb", x: 300, y: 182, labelY: 229 },
  { zone: "tal", x: 405, y: 93, labelY: 49 },
  { zone: "hameem", x: 530, y: 135, labelY: 180 },
];
export function LiwaShowcase({
  lang,
  counts,
  selected,
  onZone,
  surge,
  onSurge,
}: {
  lang: Lang;
  counts: Record<Zone, number>;
  selected: Zone;
  onZone: (zone: Zone) => void;
  surge: boolean;
  onSurge: () => void;
}) {
  const t = copy[lang];
  const traffic = balance(counts);
  const [digest, setDigest] = useState("");
  useEffect(() => {
    void sha256("wasl:sample:LIWA-26-DABBAS:mezairaa").then(setDigest);
  }, []);
  return (
    <div className="liwa-showcase" data-testid="liwa-showcase">
      <div className="observatory">
        <div className="observatory-heading">
          <span className="live-label">
            <i />
            {t.observatory}
          </span>
          <bdi className="hero-coordinates" data-testid="hero-coordinates">
            23.14° N · 53.79° E
          </bdi>
        </div>
        <div className="observatory-title">
          <span>{t.crescentTelemetry}</span>
          <span className="telemetry-index" aria-hidden="true">
            01 — 05
          </span>
        </div>
        <svg
          className="hero-arc"
          viewBox="0 0 600 256"
          aria-label={t.arcDescription}
        >
          <defs>
            <pattern
              id="hero-contours"
              width="110"
              height="64"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M-20 44Q35-12 100 38T210 30M-20 54Q35-2 100 48T210 40M-20 64Q35 8 100 58T210 50"
                fill="none"
                stroke="currentColor"
                strokeWidth=".7"
              />
            </pattern>
          </defs>
          <rect
            width="600"
            height="256"
            fill="url(#hero-contours)"
            opacity=".17"
          />
          <path
            className="oasis-arc"
            d="M70 149Q125 65 190 94T300 182Q343 59 405 93T530 135"
          />
          {nodes.map(({ zone, x, y, labelY }) => {
            const data = traffic.find((z) => z.zone === zone)!;
            return (
              <g
                key={zone}
                role="button"
                tabIndex={0}
                aria-label={`${t.showOnMap}: ${zoneNames[zone][lang]}`}
                aria-pressed={selected === zone}
                className={`hero-zone ${data.multiplier > 1 ? "is-boosted" : ""} ${selected === zone ? "is-selected" : ""}`}
                data-testid={`hero-zone-${zone}`}
                onClick={() => onZone(zone)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onZone(zone);
                  }
                }}
              >
                <circle className="zone-hit-area" cx={x} cy={y} r="28" />
                <circle className="zone-pulse" cx={x} cy={y} r="22" />
                <circle className="zone-orbit" cx={x} cy={y} r="17" />
                <circle className="zone-core" cx={x} cy={y} r="5" />
                <text
                  x={x}
                  y={labelY}
                  textAnchor="middle"
                  className="hero-zone-name"
                >
                  {zoneShortNames[zone][lang]}
                </text>
                <g
                  transform={`translate(${x - 24} ${y - 40})`}
                  className="hero-multiplier"
                >
                  <rect width="48" height="21" rx="10" />
                  <text x="24" y="14" textAnchor="middle">
                    {data.multiplier.toFixed(1)}×
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
        <div className="observatory-footer">
          <span>{t.localTelemetry}</span>
          <button
            className="telemetry-control"
            aria-pressed={surge}
            onClick={onSurge}
          >
            {surge ? t.restoreBalance : t.previewBoost}
            <span aria-hidden="true">↗</span>
          </button>
        </div>
      </div>
      <div className="origin-preview" data-testid="origin-preview">
        <AlSaduDivider />
        <div className="sample-heading">
          <span>{t.sampleCertificate}</span>
          <span className="sample-number">№ 001 / LIWA</span>
        </div>
        <div className="preview-body">
          <div>
            <p className="origin-calligraphy" lang="ar" dir="rtl">
              وَصْل · أصل معتمد
            </p>
            <h2>{t.sampleBatch}</h2>
            <p className="preview-batch">
              <span>{t.batch}</span>
              <bdi>LIWA-26-DABBAS</bdi>
            </p>
          </div>
          <div className="foil-seal" aria-hidden="true">
            <span>وَصْل</span>
            <small>AL DHAFRA</small>
            <span className="seal-stars">✦ · ✦</span>
          </div>
        </div>
        <div className="hash-ticker">
          <span>SHA-256</span>
          <code>
            {digest ? `${digest.slice(0, 14)} ··· ${digest.slice(-10)}` : "···"}
          </code>
          <span aria-hidden="true">↗</span>
        </div>
        <p className="sample-disclaimer">{t.demoWarning}</p>
      </div>
    </div>
  );
}
