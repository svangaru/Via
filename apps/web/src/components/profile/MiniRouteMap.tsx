import type { RouteStop } from "@/server/profile";
import type { CountryImage } from "@via/core/country-images";

/**
 * A small route sketch for trip cards: stops projected into a box, joined in
 * visiting order. Plain SVG, so a page of cards costs no map tiles or tokens.
 * With a photo, the route is drawn in white over the country's picture, muted
 * so the line stays readable.
 */
export function MiniRouteMap({
  stops,
  className = "",
  photo = null,
  sizes = "(min-width: 1024px) 400px, 100vw",
}: {
  stops: RouteStop[];
  className?: string;
  photo?: CountryImage | null;
  /** How wide the box is drawn, so the browser picks the 640 or 1280 photo. */
  sizes?: string;
}) {
  const W = 240;
  const H = 120;

  if (photo) {
    return (
      <div className={`relative overflow-hidden bg-graphite-200 ${className}`} style={{ aspectRatio: `${W}/${H}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.src}
          srcSet={photo.srcSet}
          sizes={sizes}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover [filter:saturate(0.4)_contrast(0.92)_brightness(1.04)] dark:[filter:saturate(0.35)_contrast(0.9)_brightness(0.8)]"
        />
        {/* Warm wash plus a darker foot, so a white route reads on any photo. */}
        <div className="absolute inset-0 bg-[rgba(214,198,170,0.18)] mix-blend-multiply" aria-hidden />
        <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/20 to-black/45" aria-hidden />
        {stops.length > 0 && <RouteSvg stops={stops} light className="absolute inset-0 h-full w-full" />}
      </div>
    );
  }

  if (stops.length === 0) {
    return (
      <div
        className={`flex items-center justify-center bg-linen text-xs text-graphite-500 ${className}`}
        style={{ aspectRatio: `${W}/${H}` }}
      >
        No route yet
      </div>
    );
  }

  return <RouteSvg stops={stops} className={`bg-linen ${className}`} />;
}

function RouteSvg({ stops, className, light = false }: { stops: RouteStop[]; className: string; light?: boolean }) {
  const W = 240;
  const H = 120;
  const PAD = 16;
  // Equirectangular with longitude scaled by latitude, which is fine at country scale.
  const midLat = stops.reduce((s, p) => s + p.lat, 0) / stops.length;
  const kx = Math.cos((midLat * Math.PI) / 180);
  const xs = stops.map((p) => p.lng * kx);
  const ys = stops.map((p) => -p.lat);
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const span = Math.max(
    maxX - minX,
    (maxY - minY) * ((W - 2 * PAD) / (H - 2 * PAD)),
    0.5,
  );
  const scale = (W - 2 * PAD) / span;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const pts = stops.map((_, i) => ({
    x: W / 2 + (xs[i] - cx) * scale,
    y: H / 2 + (ys[i] - cy) * scale,
  }));
  const path = pts
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  const label = stops
    .map((s) => s.city)
    .filter((c, i, a) => a.indexOf(c) === i)
    .join(" → ");

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      role="img"
      aria-label={`Route: ${label}`}
    >
      {light && <path d={path} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={3} strokeLinejoin="round" />}
      <path
        d={path}
        fill="none"
        stroke={light ? "#FFFFFF" : "#0A0A0A"}
        strokeWidth={light ? 1.5 : 1.25}
        strokeDasharray="3 3"
      />
      {pts.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={i === 0 ? 4.5 : 3.5}
          className={i === 0 ? "fill-emerald" : light ? "fill-white" : "fill-ink"}
          stroke={light && i > 0 ? "rgba(0,0,0,0.45)" : "#fff"}
          strokeWidth={1.5}
        />
      ))}
    </svg>
  );
}
