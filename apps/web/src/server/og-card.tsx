import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { countryImage, imageIndexFor } from "@via/core/country-images";
import type { ShareCard } from "@via/core/share-card";

/** Open Graph card size (what chat apps and social sites expect). */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

// Design tokens from globals.css (light theme): ink, linen, sand, emerald.
const INK = "#0A0A0A";
const LINEN = "#F3EFE6";
const SAND = "#E3DACA";
const EMERALD = "#0E3B2C";
const G200 = "#BBBDC2";

/**
 * The country photo as a data URL, read from public/ at request time (the
 * 1280 px crop; next.config traces these files into the image routes). Null
 * when the country has no photo or the file can't be read, and the card
 * falls back to plain ink.
 */
async function photoDataUrl(card: ShareCard): Promise<string | null> {
  if (!card.countryCode) return null;
  const img = countryImage(card.countryCode, imageIndexFor(card.photoKey));
  if (!img) return null;
  const file = img.src.replace("-640.jpg", "-1280.jpg");
  try {
    const bytes = await readFile(path.join(process.cwd(), "public", file));
    return `data:image/jpeg;base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Draws a share card: photo on the right half, ink panel with the copy on the left. */
export async function renderShareCard(card: ShareCard): Promise<ImageResponse> {
  const photo = await photoDataUrl(card);
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: INK, color: LINEN }}>
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt=""
            width={1260}
            height={630}
            style={{ position: "absolute", top: 0, left: 0, width: 1260, height: 630, objectFit: "cover" }}
          />
        )}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            display: "flex",
            background: photo
              ? "linear-gradient(90deg, rgba(10,10,10,0.94) 0%, rgba(10,10,10,0.86) 45%, rgba(10,10,10,0.15) 85%)"
              : INK,
          }}
        />
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: 760,
            height: "100%",
            padding: "56px 64px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ fontSize: 40, letterSpacing: -1.5, color: LINEN }}>via</div>
            <div style={{ fontSize: 22, color: G200, letterSpacing: 1 }}>{card.eyebrow}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div
              style={{
                fontSize: card.title.length > 28 ? 60 : 76,
                lineHeight: 1.02,
                letterSpacing: -2.5,
                color: "#FFFFFF",
                maxHeight: 240,
                overflow: "hidden",
              }}
            >
              {card.title}
            </div>
            {card.dates && <div style={{ fontSize: 32, color: SAND }}>{card.dates}</div>}
            {card.detail && <div style={{ fontSize: 28, color: G200 }}>{card.detail}</div>}
          </div>
          <div style={{ display: "flex" }}>
            <div
              style={{
                display: "flex",
                fontSize: 26,
                padding: "14px 26px",
                borderRadius: 6,
                background: card.countryCode ? LINEN : EMERALD,
                color: card.countryCode ? INK : LINEN,
              }}
            >
              {card.cta}
            </div>
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } },
  );
}
