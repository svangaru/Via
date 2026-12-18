"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLOBE_COUNTRIES } from "@via/core/constants";
import type { CountryFit } from "@via/core/group-trip";

const Globe = dynamic(() => import("./FitGlobeInner"), { ssr: false });

const material = new THREE.MeshPhongMaterial({ color: 0x141415, emissive: 0x0a0a0a, shininess: 4 });
const COLOR: Record<CountryFit["level"], string> = { suits: "#34B27D", fair: "#E3DACA", poor: "#5C5D61" };

type Point = { code: string; name: string; lat: number; lng: number; fit: CountryFit | null };

/**
 * The globe for the destination step: countries that suit the group's dates
 * light up green, fair ones sand, poor ones grey. Clicking a country votes.
 */
export function FitGlobe({
  fits,
  candidates,
  selected,
  onPick,
}: {
  fits: CountryFit[];
  candidates: string[];
  /** Countries I voted for. */
  selected: string[];
  onPick?: (code: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [land, setLand] = useState<object[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch("/data/countries-110m.geojson")
      .then((r) => r.json())
      .then((geo: { features?: object[] }) => !cancelled && setLand(geo.features ?? []))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const points: Point[] = useMemo(
    () =>
      GLOBE_COUNTRIES.filter((c) => candidates.includes(c.code)).map((c) => ({
        code: c.code,
        name: c.name,
        lat: c.lat,
        lng: c.lng,
        fit: fits.find((f) => f.code === c.code) ?? null,
      })),
    [fits, candidates],
  );
  const rings = useMemo(() => points.filter((p) => p.fit?.level === "suits"), [points]);
  // Face the candidates (their average point; fine for a shortlist in one region or all ten).
  const center = useMemo(() => {
    const shown = points.length > 4 ? points.filter((p) => p.fit?.level === "suits") : points;
    const use = shown.length ? shown : points;
    if (!use.length) return null;
    return { lat: use.reduce((s, p) => s + p.lat, 0) / use.length, lng: use.reduce((s, p) => s + p.lng, 0) / use.length };
  }, [points]);

  return (
    <div ref={ref} className="via-fixed relative h-[380px] w-full overflow-hidden rounded bg-ink">
      {size.width > 0 && (
        <Globe
          center={center}
          width={size.width}
          height={size.height}
          backgroundColor="rgba(0,0,0,0)"
          globeMaterial={material}
          showAtmosphere={false}
          polygonsData={land}
          polygonAltitude={0.006}
          polygonCapColor={() => "rgba(55,55,57,0.85)"}
          polygonSideColor={() => "rgba(0,0,0,0)"}
          polygonStrokeColor={() => "rgba(142,143,147,0.35)"}
          pointsData={points}
          pointLat={(d: object) => (d as Point).lat}
          pointLng={(d: object) => (d as Point).lng}
          pointColor={(d: object) => {
            const p = d as Point;
            if (selected.includes(p.code)) return "#FFFFFF";
            return p.fit ? COLOR[p.fit.level] : "#E3DACA";
          }}
          pointAltitude={(d: object) => (selected.includes((d as Point).code) ? 0.14 : (d as Point).fit?.level === "suits" ? 0.09 : 0.04)}
          pointRadius={0.6}
          pointLabel={(d: object) => {
            const p = d as Point;
            const why = p.fit?.reasons.join(" · ") ?? "";
            return `<div style="font-family:var(--font-sans),sans-serif;background:#0A0A0A;border:1px solid #373739;border-radius:4px;padding:8px 10px;color:#fff;max-width:260px">
              <div style="font-size:14px;font-weight:500">${p.name}${p.fit ? ` · ${p.fit.score}/100` : ""}</div>
              <div style="font-size:12px;color:#BBBDC2;margin-top:2px">${why}</div>
            </div>`;
          }}
          onPointClick={(d: object) => onPick?.((d as Point).code)}
          ringsData={rings}
          ringColor={() => (t: number) => `rgba(52,178,125,${1 - t})`}
          ringMaxRadius={4}
          ringPropagationSpeed={1.4}
          ringRepeatPeriod={1400}
        />
      )}
    </div>
  );
}
