"use client";

import { useEffect, useRef } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import type { ComponentProps } from "react";

/**
 * react-globe.gl loaded directly (FitGlobe imports this file client-only), so
 * a ref can turn the globe to face the candidate countries.
 */
export default function FitGlobeInner({
  center,
  ...props
}: ComponentProps<typeof Globe> & { center: { lat: number; lng: number } | null }) {
  const ref = useRef<GlobeMethods | undefined>(undefined);
  useEffect(() => {
    if (center) ref.current?.pointOfView({ lat: center.lat, lng: center.lng, altitude: 1.6 }, 800);
  }, [center]);
  return <Globe ref={ref} {...props} />;
}
