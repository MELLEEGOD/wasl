import { useEffect, useEffectEvent, useRef, useState } from "react";
import type L from "leaflet";
import "leaflet/dist/leaflet.css";
import { producers, zoneNames, zoneShortNames } from "../lib/data";
import { balance, positions, route, type Zone } from "../lib/load-balancer";
import { copy, type Lang } from "../lib/i18n";
import { zones } from "../lib/schemas";
export function OasisMap({
  lang,
  counts,
  offline,
  onSelect,
  selected,
  onZoneChange: setSelected,
}: {
  lang: Lang;
  counts: Record<Zone, number>;
  offline: boolean;
  onSelect: (id: string) => void;
  selected: Zone;
  onZoneChange: (zone: Zone) => void;
}) {
  const t = copy[lang];
  const traffic = balance(counts);
  const [online, setOnline] = useState(false);
  const [failed, setFailed] = useState(false);
  const [library, setLibrary] = useState<typeof import("leaflet") | null>(null);
  const mapElement = useRef<HTMLDivElement>(null);
  const leafletMap = useRef<L.Map | null>(null);
  const zoneRings = useRef<Partial<Record<Zone, L.Circle>>>({});
  const zoneLabels = useRef<Partial<Record<Zone, HTMLElement>>>({});
  const producerPins = useRef<Record<string, L.CircleMarker>>({});
  const trip = route("moreeb", selected);
  const chooseZone = useEffectEvent((zone: Zone) => setSelected(zone));
  const chooseProducer = useEffectEvent((id: string, zone: Zone) => {
    setSelected(zone);
    onSelect(id);
  });
  const updateLayers = useEffectEvent(() => {
    if (!leafletMap.current) return;
    for (const zone of traffic) {
      zoneRings.current[zone.zone]?.setStyle({
        color: zone.status === "saturated" ? "#a84d34" : "#1d6450",
        weight: zone.zone === selected ? 4 : 1,
        fillOpacity: zone.zone === selected ? 0.3 : 0.15,
      });
      const label = zoneLabels.current[zone.zone];
      if (label) {
        label.textContent = `${zoneNames[zone.zone][lang]} · ${zone.multiplier.toFixed(1)}×`;
        label.lang = lang;
        label.dir = lang === "ar" ? "rtl" : "ltr";
      }
    }
    for (const producer of producers)
      producerPins.current[producer.id]
        ?.getElement()
        ?.setAttribute("aria-label", `${t.meetHost}: ${producer.name[lang]}`);
  });
  useEffect(() => {
    if (!online || offline || library) return;
    let active = true;
    import("leaflet")
      .then((module) => {
        if (active) setLibrary(module);
      })
      .catch(() => {
        if (active) {
          setFailed(true);
          setOnline(false);
        }
      });
    return () => {
      active = false;
    };
  }, [online, offline, library]);
  useEffect(() => {
    if (!online || offline || !mapElement.current || !library) return;
    const L = library;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const map = L.map(mapElement.current, {
      zoomAnimation: !reducedMotion,
      fadeAnimation: !reducedMotion,
      inertia: !reducedMotion,
    }).setView([23.07, 53.95], 10);
    leafletMap.current = map;
    zoneRings.current = {};
    zoneLabels.current = {};
    producerPins.current = {};
    const tiles = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { attribution: "© OpenStreetMap" },
    ).addTo(map);
    let errors = 0;
    const tileError = () => {
      if (++errors >= 2) {
        setFailed(true);
        setOnline(false);
      }
    };
    tiles.on("tileerror", tileError);
    tiles.on("loading", () => {
      errors = 0;
    });
    zones.forEach((zone) => {
      const p = producers.find((p) => p.zone === zone)!;
      zoneRings.current[zone] = L.circle([p.lat, p.lng], {
        radius: 2800,
        fillOpacity: 0.18,
      }).addTo(map);
      const text = document.createElement("span");
      zoneLabels.current[zone] = text;
      const marker = L.marker([p.lat, p.lng], {
        autoPanOnFocus: false,
        icon: L.divIcon({
          html: text,
          className: "map-label",
          iconSize: [160, 36],
        }),
      })
        .addTo(map)
        .on("click", () => chooseZone(zone));
      const icon = marker.getElement();
      const reveal = () =>
        map.panInside([p.lat, p.lng], {
          padding: [96, 36],
          animate: !reducedMotion,
        });
      icon?.addEventListener("focus", reveal);
      marker.on("remove", () => icon?.removeEventListener("focus", reveal));
    });
    producers.forEach((p) => {
      const pin = L.circleMarker([p.lat, p.lng], {
        radius: 5,
        color: "#153d35",
      })
        .addTo(map)
        .on("click", () => {
          chooseProducer(p.id, p.zone);
        });
      producerPins.current[p.id] = pin;
      const element = pin.getElement();
      if (element) {
        element.setAttribute("tabindex", "0");
        element.setAttribute("role", "button");
        const activate = (event: Event) => {
          const key = (event as KeyboardEvent).key;
          if (key === "Enter" || key === " ") {
            event.preventDefault();
            event.stopPropagation();
            chooseProducer(p.id, p.zone);
          }
        };
        element.addEventListener("keydown", activate);
        const reveal = () =>
          map.panInside([p.lat, p.lng], {
            padding: [24, 24],
            animate: !reducedMotion,
          });
        element.addEventListener("focus", reveal);
        pin.on("remove", () => {
          element.removeEventListener("keydown", activate);
          element.removeEventListener("focus", reveal);
        });
      }
    });
    updateLayers();
    return () => {
      tiles.off();
      leafletMap.current = null;
      zoneRings.current = {};
      zoneLabels.current = {};
      producerPins.current = {};
      map.remove();
    };
  }, [online, offline, library]);
  useEffect(() => {
    updateLayers();
  }, [lang, counts, selected, online, offline, library]);
  useEffect(() => {
    if (!online || offline || !leafletMap.current) return;
    const producer = producers.find((p) => p.zone === selected)!;
    leafletMap.current.panTo([producer.lat, producer.lng], {
      animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
  }, [selected, online, offline, library]);
  return (
    <section className="oasis-section" data-selected-zone={selected}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t.mapEyebrow}</p>
          <h2>{t.mapTitle}</h2>
        </div>
        <span className="badge">{offline ? t.offlineMap : t.localMap}</span>
      </div>
      <div className="map-shell">
        <div className="map-toolbar">
          <span>◉ {t.liveBalance}</span>
          <button
            className="text-button"
            disabled={offline}
            onClick={() => {
              setOnline((v) => !v);
              setFailed(false);
            }}
          >
            {online ? t.vectorMap : t.streetMap}
          </button>
        </div>
        {failed && (
          <p className="notice" role="status">
            {t.tileFailure}
          </p>
        )}
        {online && !offline ? (
          <div
            className="leaflet-map"
            role="region"
            ref={mapElement}
            aria-label={t.mapTitle}
            aria-busy={!library}
          >
            {!library && <p role="status">{t.loadingMap}</p>}
          </div>
        ) : (
          <div className="vector-map">
            <svg viewBox="0 0 860 380" role="img" aria-label={t.mapDescription}>
              <defs>
                <pattern
                  id="dunes"
                  width="70"
                  height="35"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M-10 25 Q25 -5 60 25 T130 25"
                    fill="none"
                    stroke="#cbbf9b"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect width="860" height="380" fill="#e9e4d1" />
              <rect width="860" height="380" fill="url(#dunes)" />
              <path
                d="M100 200 Q250 60 430 135 T770 110"
                fill="none"
                stroke="#aebd91"
                strokeWidth="40"
                opacity=".45"
              />
              <path
                d="M180 150 L340 115 L390 260 L480 200 L695 130 M340 115 L480 200 M340 115 L695 130"
                fill="none"
                stroke="#a0967b"
                strokeWidth="3"
                strokeDasharray="5 6"
              />
              <polyline
                points={trip.path.map((z) => positions[z].join(",")).join(" ")}
                fill="none"
                stroke="#153d35"
                strokeWidth="5"
              />
              {traffic.map((z) => {
                const [x, y] = positions[z.zone];
                return (
                  <g
                    key={z.zone}
                    data-zone={z.zone}
                    className={
                      selected === z.zone ? "map-zone is-selected" : "map-zone"
                    }
                  >
                    <circle
                      cx={x}
                      cy={y}
                      r={
                        selected === z.zone
                          ? 38
                          : z.status === "saturated"
                            ? 35
                            : 26
                      }
                      fill={z.status === "saturated" ? "#b56343" : "#4c795c"}
                      opacity={selected === z.zone ? ".3" : ".16"}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r="9"
                      fill={selected === z.zone ? "#153d35" : "#95713c"}
                    />
                    <text
                      x={x}
                      y={y - 43}
                      textAnchor="middle"
                      className="map-text"
                    >
                      <tspan className="map-long-name">
                        {zoneNames[z.zone][lang]}
                      </tspan>
                      <tspan className="map-short-name">
                        {zoneShortNames[z.zone][lang]}
                      </tspan>
                    </text>
                    <rect
                      x={x - 29}
                      y={y + 14}
                      width="58"
                      height="26"
                      rx="13"
                      fill="#153d35"
                    />
                    <text
                      x={x}
                      y={y + 32}
                      textAnchor="middle"
                      fill="#fff"
                      fontSize="14"
                    >
                      {z.multiplier.toFixed(1)}×
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
        <div className="zone-tabs" aria-label={t.chooseZone}>
          {zones.map((z) => (
            <button
              key={z}
              aria-pressed={selected === z}
              onClick={() => setSelected(z)}
            >
              {zoneNames[z][lang]}
            </button>
          ))}
        </div>
        <div className="route-info">
          <strong>{t.routeFromHub}</strong>
          <span>
            {trip.path.map((z) => zoneNames[z][lang]).join(" → ")} · {trip.km}{" "}
            {t.km}
          </span>
          <small>{t.schematic}</small>
        </div>
      </div>
      <div className="zone-metrics">
        {traffic.map((z) => (
          <div key={z.zone}>
            <span className={`dot ${z.status}`} />
            <span>{zoneNames[z.zone][lang]}</span>
            <strong>
              {z.visitors} · {z.multiplier.toFixed(1)}×
            </strong>
            <small>{t[z.status]}</small>
          </div>
        ))}
      </div>
    </section>
  );
}
