import type { RouteStop } from "@/server/profile";

/**
 * A small route sketch for trip cards: stops projected into a box, joined in
 * visiting order. Plain SVG, so a page of cards costs no map tiles or tokens.
 */
export function MiniRouteMap({
  stops,
  className = "",
}: {
  stops: RouteStop[];
  className?: string;
}) {
  const W = 240;
  const H = 120;
  const PAD = 16;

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
      className={`bg-linen ${className}`}
      role="img"
      aria-label={`Route: ${label}`}
    >
      <path
        d={path}
        fill="none"
        stroke="#0A0A0A"
        strokeWidth={1.25}
        strokeDasharray="3 3"
      />
      {pts.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={i === 0 ? 4.5 : 3.5}
          className={i === 0 ? "fill-emerald" : "fill-ink"}
          stroke="#fff"
          strokeWidth={1.5}
        />
      ))}
    </svg>
  );
}
