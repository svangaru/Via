import type { Metadata } from "next";
import { prisma } from "@via/db/client";
import { loadSharedItinerary } from "@via/db/persist";
import { toIsoDate } from "@via/core/dates";
import { countryFlavor } from "@via/core/constants";
import { isInviteToken } from "@via/core/roles";
import { inviteExpiry } from "@via/core/group-trip";
import { GENERIC_PREVIEW, invitePreview, routeCities, sharePreview, type LinkPreview } from "@via/core/share-card";
import { isValidShareToken } from "./sharing";

/**
 * Link-preview tags for invite and share links. Dead, revoked or expired
 * links get the generic Via preview, so an old link in a chat shows nothing
 * about the trip.
 */
export async function loadInvitePreview(token: string, now = new Date()): Promise<LinkPreview> {
  if (!isInviteToken(token)) return GENERIC_PREVIEW;
  const invite = await prisma.tripInvite.findUnique({
    where: { token },
    select: {
      role: true,
      revokedAt: true,
      createdAt: true,
      trip: {
        select: {
          id: true,
          tripName: true,
          countries: true,
          startDate: true,
          endDate: true,
          groupStage: true,
          datesPickedAt: true,
          creator: { select: { name: true } },
        },
      },
    },
  });
  if (!invite || invite.revokedAt || (invite.role !== "editor" && invite.role !== "viewer")) return GENERIC_PREVIEW;
  const t = invite.trip;
  const isGroup = t.groupStage !== null;
  if (inviteExpiry(invite.createdAt, { isGroup, datesPickedAt: t.datesPickedAt }) <= now) return GENERIC_PREVIEW;
  const code = t.countries[0] ?? null;
  return invitePreview({
    tripId: t.id,
    countryCode: code,
    countryName: code ? countryFlavor(code).name : null,
    startDate: toIsoDate(t.startDate),
    endDate: toIsoDate(t.endDate),
    group: isGroup ? { name: t.tripName, datesPicked: !!t.datesPickedAt } : null,
    organizerName: t.creator.name,
  });
}

export async function loadSharePreview(token: string): Promise<LinkPreview> {
  if (!isValidShareToken(token)) return GENERIC_PREVIEW;
  const shared = await loadSharedItinerary(token);
  if (!shared) return GENERIC_PREVIEW;
  const code = shared.trip.countries[0] ?? null;
  return sharePreview({
    tripId: shared.trip.id,
    tripName: shared.trip.tripName,
    countryCode: code,
    countryName: code ? countryFlavor(code).name : null,
    startDate: toIsoDate(shared.trip.startDate),
    endDate: toIsoDate(shared.trip.endDate),
    cities: routeCities(shared.days),
  });
}

/** Page metadata from a preview: title, description, Open Graph and Twitter tags; never indexed. */
export function previewMetadata(p: LinkPreview): Metadata {
  const images = [{ url: p.image, width: 1280, height: 640, alt: p.imageAlt }];
  return {
    title: p.title,
    description: p.description,
    openGraph: { title: p.title, description: p.description, type: "website", siteName: "Via", images },
    twitter: { card: "summary_large_image", title: p.title, description: p.description, images },
    robots: { index: false },
  };
}
