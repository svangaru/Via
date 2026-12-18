"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import * as THREE from "three";
import { GLOBE_COUNTRIES } from "@via/core/constants";
import { useToast } from "@/components/ui/Toast";
import { LaunchTransition } from "@/components/globe/LaunchTransition";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { Button } from "@/components/ui/primitives";

// react-globe.gl touches `window`, so it must load client-only.
const Globe = dynamic(() => import("react-globe.gl"), { ssr: false });

type GlobeCountry = (typeof GLOBE_COUNTRIES)[number];

// Monochrome globe: near-black sphere, graphite land, sand for live countries.
const inkGlobeMaterial = new THREE.MeshPhongMaterial({
  color: 0x141415,
  emissive: 0x0a0a0a,
  shininess: 4,
});

export function GlobeLanding() {
  const router = useRouter();
  const { show, toast } = useToast();
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [selected, setSelected] = useState<string[]>([]);
  const [launching, setLaunching] = useState(false);
  const [landPolygons, setLandPolygons] = useState<object[]>([]);

  // Load country borders for the globe surface (bundled, fetched once).
  useEffect(() => {
    let cancelled = false;
    fetch("/data/countries-110m.geojson")
      .then((r) => r.json())
      .then((geo: { features?: object[] }) => {
        if (!cancelled) setLandPolygons(geo.features ?? []);
      })
      .catch(() => {
        /* globe still renders with markers if borders fail to load */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const points = useMemo(() => GLOBE_COUNTRIES.map((c) => ({ ...c })), []);
  const rings = useMemo(
    () => GLOBE_COUNTRIES.filter((c) => c.active).map((c) => ({ lat: c.lat, lng: c.lng })),
    [],
  );

  // One country per trip — selecting a new country replaces the current pick.
  const toggle = (code: string) => {
    setSelected((s) => (s.includes(code) ? [] : [code]));
  };

  const onPointClick = (point: object) => {
    const c = point as GlobeCountry;
    if (c.active) toggle(c.code);
    else show(`${c.name} is coming soon.`);
  };

  const destinationLabel = selected
    .map((code) => GLOBE_COUNTRIES.find((g) => g.code === code)?.name ?? code)
    .join(" · ");

  const plan = () => {
    if (!selected.length || launching) return;
    setLaunching(true);
    // Let the warp transition play before routing to the wizard.
    setTimeout(() => router.push(`/plan?countries=${selected.join(",")}`), 1150);
  };

  return (
    <div className="via-fixed relative h-screen w-full overflow-hidden bg-ink">
      <div ref={containerRef} className="absolute inset-0">
        {size.width > 0 && (
          <Globe
            width={size.width}
            height={size.height}
            backgroundColor="rgba(0,0,0,0)"
            globeMaterial={inkGlobeMaterial}
            showAtmosphere={false}
            polygonsData={landPolygons}
            polygonAltitude={0.006}
            polygonCapColor={() => "rgba(55,55,57,0.85)"}
            polygonSideColor={() => "rgba(0,0,0,0)"}
            polygonStrokeColor={() => "rgba(142,143,147,0.35)"}
            pointsData={points}
            pointLat={(d: object) => (d as GlobeCountry).lat}
            pointLng={(d: object) => (d as GlobeCountry).lng}
            pointColor={(d: object) => {
              const c = d as GlobeCountry;
              // Picked country: bright emerald so it reads on the black globe.
              if (selected.includes(c.code)) return "#34B27D";
              return c.active ? "#E3DACA" : "#5C5D61";
            }}
            pointAltitude={(d: object) => {
              const c = d as GlobeCountry;
              if (selected.includes(c.code)) return 0.12;
              return c.active ? 0.06 : 0.02;
            }}
            pointRadius={(d: object) => ((d as GlobeCountry).active ? 0.6 : 0.4)}
            pointLabel={(d: object) => {
              const c = d as GlobeCountry;
              return `<div style="font-family:var(--font-sans),sans-serif;background:#0A0A0A;border:1px solid #373739;border-radius:4px;padding:8px 10px;color:#fff">
                <div style="font-size:14px;font-weight:500">${c.name}</div>
                <div style="font-size:12px;color:#BBBDC2;margin-top:2px">${c.active ? "Live · click to select" : "Coming soon"}</div>
              </div>`;
            }}
            onPointClick={onPointClick}
            ringsData={rings}
            ringColor={() => (t: number) => `rgba(227,218,202,${1 - t})`}
            ringMaxRadius={4}
            ringPropagationSpeed={1.4}
            ringRepeatPeriod={1200}
          />
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 px-6 pt-8 md:px-10">
        <div className="pointer-events-auto mx-auto max-w-[1280px]">
          <SiteHeader tone="light" cta={false} />
        </div>
        <div className="mx-auto max-w-[1280px] pt-16">
          <p className="pb-4 font-mono text-[13px] text-graphite-400">step 01 — destination</p>
          <h1 className="max-w-[560px] text-[clamp(40px,5vw,64px)] font-light leading-none tracking-tightest text-white">
            Where are you going?
          </h1>
          <p className="mt-5 max-w-[420px] text-[17px] leading-[1.45] text-graphite-200">
            Spin the globe and click a sand-colored marker. Your pick turns green. Grey ones are coming soon.
          </p>
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 border-t border-graphite-600 bg-ink/80 backdrop-blur-[16px]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-5 md:px-10">
          <div className="flex min-h-10 items-center gap-3">
            <span className="font-mono text-[12px] uppercase tracking-label text-graphite-400">Destination</span>
            {selected.length ? (
              selected.map((code) => {
                const c = GLOBE_COUNTRIES.find((g) => g.code === code);
                return (
                  <button
                    key={code}
                    onClick={() => toggle(code)}
                    aria-label={`Remove ${c?.name ?? code}`}
                    className="inline-flex h-10 items-center gap-2 rounded bg-white px-3 text-[15px] font-medium text-ink"
                  >
                    {c?.name}
                    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M4 4l8 8M12 4l-8 8" />
                    </svg>
                  </button>
                );
              })
            ) : (
              <span className="text-[15px] text-graphite-200">None selected yet</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => router.push("/group/new")}
              className="h-12 rounded border border-graphite-400 px-[22px] text-base font-medium text-white transition-colors hover:border-white"
            >
              Group trip
            </button>
            <Button variant="primary" arrow disabled={!selected.length} onClick={plan}>
              Plan this trip
            </Button>
          </div>
        </div>
      </div>
      {toast}
      {launching && <LaunchTransition destinationLabel={destinationLabel} />}
    </div>
  );
}
