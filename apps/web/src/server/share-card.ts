import { prisma } from "@via/db/client";
import { loadSharedItinerary } from "@via/db/persist";
import { toIsoDate } from "@via/core/dates";
import { countryFlavor } from "@via/core/constants";
import { isInviteToken } from "@via/core/roles";
import { inviteExpiry } from "@via/core/group-trip";
import { GENERIC_CARD, inviteCard, routeCities, sharedTripCard, type ShareCard } from "@via/core/share-card";
import { isValidShareToken } from "./sharing";

/**
 * What the link-preview card says for an invite link. Dead, revoked or
 * expired links get the generic Via card, so an old link in a chat shows
 * nothing about the trip.
 */
export async function loadInviteCard(token: string, now = new Date()): Promise<ShareCard> {
  if (!isInviteToken(token)) return GENERIC_CARD;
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
  if (!invite || invite.revokedAt || (invite.role !== "editor" && invite.role !== "viewer")) return GENERIC_CARD;
  const t = invite.trip;
  const isGroup = t.groupStage !== null;
  if (inviteExpiry(invite.createdAt, { isGroup, datesPickedAt: t.datesPickedAt }) <= now) return GENERIC_CARD;
  return inviteCard({
    tripId: t.id,
    tripName: t.tripName,
    countryCodes: t.countries,
    countryNames: t.countries.map((c) => countryFlavor(c).name),
    startDate: toIsoDate(t.startDate),
    endDate: toIsoDate(t.endDate),
    group: isGroup ? { datesPicked: !!t.datesPickedAt } : null,
    organizerName: t.creator.name,
  });
}

/** What the link-preview card says for a public share link; generic when the link is off or unknown. */
export async function loadShareCard(token: string): Promise<ShareCard> {
  if (!isValidShareToken(token)) return GENERIC_CARD;
  const shared = await loadSharedItinerary(token);
  if (!shared) return GENERIC_CARD;
  const code = shared.trip.countries[0] ?? null;
  return sharedTripCard({
    tripId: shared.trip.id,
    tripName: shared.trip.tripName,
    countryCode: code,
    countryName: code ? countryFlavor(code).name : null,
    startDate: toIsoDate(shared.trip.startDate),
    endDate: toIsoDate(shared.trip.endDate),
    cities: routeCities(shared.days),
  });
}
