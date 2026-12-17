/**
 * Country photos for route and trip cards (Unsplash, chosen Dec 17, 2026).
 * Two per live country, cropped to 2:1 at 640 and 1280 px wide and stored in
 * apps/web/public/images/countries/<code>-<n>-<width>.jpg. Countries without
 * photos (the inactive ones on the globe) fall back to the plain map.
 */

export interface CountryImage {
  src: string;
  srcSet: string;
}

const WITH_PHOTOS = new Set(["BR", "ES", "FR", "GR", "IT", "JP", "MX", "PT", "TH", "TR"]);
export const IMAGES_PER_COUNTRY = 2;

/** Photo `n` (0-based, wraps) of a country, or null when it has none. */
export function countryImage(code: string, n: number): CountryImage | null {
  const c = code.toUpperCase();
  if (!WITH_PHOTOS.has(c)) return null;
  const k = (((Math.trunc(n) % IMAGES_PER_COUNTRY) + IMAGES_PER_COUNTRY) % IMAGES_PER_COUNTRY) + 1;
  const base = `/images/countries/${c.toLowerCase()}-${k}`;
  return { src: `${base}-640.jpg`, srcSet: `${base}-640.jpg 640w, ${base}-1280.jpg 1280w` };
}

/** The same photo every time for a given id (a trip keeps its picture). */
export function imageIndexFor(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % IMAGES_PER_COUNTRY;
}
