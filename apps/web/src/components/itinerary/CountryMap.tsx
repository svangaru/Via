"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import type { ItineraryDay } from "@via/core/itinerary/schema";

/**
 * Trip route on a Mapbox globe: starts on the whole globe, then flies into the
 * country. One numbered stop per city; segments between stops are drawn by
 * transport mode (line style, not colour, per the style guide).
 */

type Mode = "train" | "road" | "ferry" | "flight";

function modeOf(raw: string | undefined): Mode {
  const m = (raw ?? "").toLowerCase();
  if (/fl(y|ight)|plane|air/.test(m)) return "flight";
  if (/ferry|boat|hydrofoil/.test(m)) return "ferry";
  if (/bus|car|drive|taxi|coach|road/.test(m)) return "road";
  return "train";
}

const MODE_DASH: Record<Mode, number[] | null> = {
  train: null,
  road: [2, 2],
  ferry: [0.5, 2],
  flight: [6, 3],
};

const MODE_LABEL: Record<Mode, string> = { train: "Train", road: "Bus or car", ferry: "Ferry", flight: "Flight" };

interface Stop {
  city: string;
  lat: number;
  lng: number;
  firstDay: number;
  lastDay: number;
  arriveBy: Mode | null;
}

export function CountryMap({
  days,
  cityCoords,
  countryName,
  token,
  onFail,
}: {
  days: ItineraryDay[];
  cityCoords: Record<string, { lat: number; lng: number }>;
  countryName: string;
  token: string;
  /** Called once if the map can't load (bad token, account or style failure). */
  onFail?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;
  useEffect(() => {
    if (failed) onFailRef.current?.();
  }, [failed]);

  const stops = useMemo<Stop[]>(() => {
    const out: Stop[] = [];
    for (const d of days) {
      const c = cityCoords[d.city];
      if (!c) continue;
      const last = out[out.length - 1];
      if (last && last.city === d.city) {
        last.lastDay = d.day_number;
        continue;
      }
      out.push({
        city: d.city,
        lat: c.lat,
        lng: c.lng,
        firstDay: d.day_number,
        lastDay: d.day_number,
        arriveBy: out.length ? modeOf(d.transport_from_previous?.mode) : null,
      });
    }
    return out;
  }, [days, cityCoords]);

  const modesUsed = useMemo(
    () => [...new Set(stops.map((s) => s.arriveBy).filter((m): m is Mode => m !== null))],
    [stops],
  );

  useEffect(() => {
    if (!container.current || stops.length === 0) return;
    mapboxgl.accessToken = token;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const lats = stops.map((s) => s.lat);
    const lngs = stops.map((s) => s.lng);
    const pad = 0.6;
    const bounds = new mapboxgl.LngLatBounds(
      [Math.min(...lngs) - pad, Math.min(...lats) - pad],
      [Math.max(...lngs) + pad, Math.max(...lats) + pad],
    );

    let map: mapboxgl.Map;
    try {
      map = new mapboxgl.Map({
        container: container.current,
        style: "mapbox://styles/mapbox/light-v11",
        projection: { name: "globe" },
        center: bounds.getCenter(),
        zoom: 1.4,
        attributionControl: true,
        cooperativeGestures: true,
      });
    } catch {
      setFailed(true);
      return;
    }
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
    // Tile hiccups are routine; only an auth failure, or a style that never
    // loads, means no map. The reason goes to the console for debugging.
    let styleLoaded = false;
    const giveUp = window.setTimeout(() => {
      if (!styleLoaded) {
        console.warn("[map] Mapbox style did not load within 20 s");
        setFailed(true);
      }
    }, 20_000);
    map.on("error", (e) => {
      const err = e.error as { status?: number; message?: string } | undefined;
      console.warn("[map] Mapbox error", err?.status ?? "", err?.message ?? "");
      if (err?.status === 401 || err?.status === 403) setFailed(true);
    });

    const markers: mapboxgl.Marker[] = [];

    map.on("style.load", () => {
      styleLoaded = true;
      map.setFog({
        color: "#F3EFE6",
        "high-color": "#FFFFFF",
        "space-color": "#F3EFE6",
        "horizon-blend": 0.04,
        "star-intensity": 0,
      });

      const features = stops.slice(1).map((s, i) => ({
        type: "Feature" as const,
        properties: { mode: s.arriveBy ?? "train" },
        geometry: {
          type: "LineString" as const,
          coordinates: [
            [stops[i].lng, stops[i].lat],
            [s.lng, s.lat],
          ],
        },
      }));
      map.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features } });
      // line-dasharray can't vary per feature, so one layer per mode.
      (Object.keys(MODE_DASH) as Mode[]).forEach((mode) => {
        const dash = MODE_DASH[mode];
        map.addLayer({
          id: `route-${mode}`,
          type: "line",
          source: "route",
          filter: ["==", ["get", "mode"], mode],
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#0A0A0A",
            "line-width": 2,
            ...(dash ? { "line-dasharray": dash } : {}),
          },
        });
      });

      stops.forEach((s, i) => {
        const el = document.createElement("div");
        el.className =
          "flex h-8 w-8 items-center justify-center rounded-full bg-emerald font-mono text-xs text-white shadow-[0_0_0_3px_#fff]";
        el.textContent = String(i + 1);
        el.setAttribute("aria-label", `${s.city}, day ${s.firstDay}`);
        const dayLabel = s.lastDay !== s.firstDay ? `Days ${s.firstDay}–${s.lastDay}` : `Day ${s.firstDay}`;
        // Built with DOM nodes (not HTML strings): city names come from the model.
        const content = document.createElement("div");
        content.className = "font-sans text-sm text-ink";
        const strong = document.createElement("strong");
        strong.textContent = s.city;
        content.append(strong, document.createElement("br"), dayLabel);
        const popup = new mapboxgl.Popup({ offset: 20, closeButton: false }).setDOMContent(content);
        markers.push(new mapboxgl.Marker({ element: el }).setLngLat([s.lng, s.lat]).setPopup(popup).addTo(map));
      });

      map.fitBounds(bounds, { padding: 64, duration: reduce ? 0 : 2400, essential: false });
    });

    return () => {
      window.clearTimeout(giveUp);
      markers.forEach((m) => m.remove());
      map.remove();
    };
  }, [stops, token]);

  if (failed || stops.length === 0) {
    return (
      <div className="flex h-[400px] w-full items-center justify-center rounded border border-line bg-white px-6 text-center">
        <p className="max-w-[420px] text-[15px] text-graphite-500">
          {failed
            ? "The map couldn't load right now. The day-by-day plan is unaffected."
            : `We couldn't place this trip's cities in ${countryName} on the map yet.`}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative w-full overflow-hidden rounded border border-line bg-linen">
        <div
          ref={container}
          role="region"
          aria-label={`Map of the route through ${countryName}`}
          className="h-[min(70vh,640px)] min-h-[420px] w-full"
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-graphite-600">
        <span className="via-label">Route</span>
        {modesUsed.map((m) => (
          <span key={m} className="inline-flex items-center gap-2">
            <svg aria-hidden="true" width="32" height="4" viewBox="0 0 32 4">
              <line
                x1="1"
                y1="2"
                x2="31"
                y2="2"
                stroke="#0A0A0A"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray={MODE_DASH[m] ? MODE_DASH[m]!.map((n) => n * 2).join(" ") : undefined}
              />
            </svg>
            {MODE_LABEL[m]}
          </span>
        ))}
        <span className="text-graphite-500">
          {stops.length} stop{stops.length > 1 ? "s" : ""} · drag to spin, pinch or ⌘-scroll to zoom
        </span>
      </div>
    </div>
  );
}
