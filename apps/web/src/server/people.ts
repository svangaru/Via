import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@via/db/client";
import { toIsoDate } from "@via/core/dates";
import { countryFlavor } from "@via/core/constants";
import { isInviteToken, isTripRole, roleAfterJoin, type InviteRole, type TripRole } from "@via/core/roles";
import { INVITE_TTL_MS, PLANNING_INVITE_TTL_MS, inviteExpiry } from "@via/core/group-trip";

/**
 * Trip members and invite links (phase 5). Prisma bypasses RLS, so callers
 * check the caller's role first (loadTripAs); the functions here only enforce
 * what can't be expressed that way (the owner is never a collaborator row,
 * nobody can be made owner, joining never lowers a role).
 */

export interface Person {
  userId: string;
  name: string;
  image: string | null;
  role: TripRole;
  isMe: boolean;
}

export interface People {
  myRole: TripRole;
  members: Person[];
  /** Live invite links, for the owner only (null when off or expired). */
  invites: Record<InviteRole, LiveInvite | null> | null;
  maxPeople: number;
}

const displayName = (u: { name: string | null; email: string }) => u.name?.trim() || u.email.split("@")[0];

/**
 * Invite links stop working 24 hours after they're made (decided Dec 17,
 * 2026); on group trips still gathering dates, after 7 days or once the dates
 * are picked (phase 5.6, `inviteExpiry`).
 */
export { INVITE_TTL_MS };
/** Most people on one trip, owner included (decided Dec 17, 2026). */
export const MAX_PEOPLE = 12;

type LinkTrip = { groupStage: string | null; datesPickedAt: Date | null };
const expiresAt = (createdAt: Date, trip: LinkTrip) =>
  inviteExpiry(createdAt, { isGroup: trip.groupStage !== null, datesPickedAt: trip.datesPickedAt });

export interface LiveInvite {
  token: string;
  expiresAt: string;
}

export class JoinError extends Error {
  constructor(
    public reason: "dead" | "expired" | "full",
    message: string,
  ) {
    super(message);
  }
}

export async function loadPeople(tripId: string, userId: string, myRole: TripRole): Promise<People> {
  const trip = await prisma.trip.findUniqueOrThrow({
    where: { id: tripId },
    select: {
      groupStage: true,
      datesPickedAt: true,
      creator: { select: { id: true, name: true, email: true, image: true } },
      collaborators: {
        orderBy: { joinedAt: "asc" },
        select: { role: true, user: { select: { id: true, name: true, email: true, image: true } } },
      },
      invites:
        myRole === "owner"
          ? {
              where: { revokedAt: null, createdAt: { gt: new Date(Date.now() - PLANNING_INVITE_TTL_MS) } },
              select: { role: true, token: true, createdAt: true },
            }
          : false,
    },
  });
  const members: Person[] = [
    { userId: trip.creator.id, name: displayName(trip.creator), image: trip.creator.image, role: "owner", isMe: trip.creator.id === userId },
    ...trip.collaborators
      .filter((c) => c.user.id !== trip.creator.id && isTripRole(c.role) && c.role !== "owner")
      .map((c) => ({
        userId: c.user.id,
        name: displayName(c.user),
        image: c.user.image,
        role: c.role as TripRole,
        isMe: c.user.id === userId,
      })),
  ];
  const live = (role: InviteRole): LiveInvite | null => {
    const i = trip.invites?.find((x) => x.role === role && expiresAt(x.createdAt, trip).getTime() > Date.now());
    return i ? { token: i.token, expiresAt: expiresAt(i.createdAt, trip).toISOString() } : null;
  };
  const invites = myRole === "owner" ? { editor: live("editor"), viewer: live("viewer") } : null;
  return { myRole, members, invites, maxPeople: MAX_PEOPLE };
}

/** A new link for the role (24 hours, or 7 days on a group trip gathering dates); the old one stops working. */
export async function resetInvite(tripId: string, ownerId: string, role: InviteRole): Promise<LiveInvite> {
  const token = randomBytes(16).toString("hex");
  const [, created, trip] = await prisma.$transaction([
    prisma.tripInvite.updateMany({ where: { tripId, role, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.tripInvite.create({ data: { tripId, role, token, createdBy: ownerId }, select: { createdAt: true } }),
    prisma.trip.findUniqueOrThrow({ where: { id: tripId }, select: { groupStage: true, datesPickedAt: true } }),
  ]);
  return { token, expiresAt: expiresAt(created.createdAt, trip).toISOString() };
}

/** Turns the role's link off. */
export async function revokeInvite(tripId: string, role: InviteRole): Promise<void> {
  await prisma.tripInvite.updateMany({ where: { tripId, role, revokedAt: null }, data: { revokedAt: new Date() } });
}

export interface InviteInfo {
  tripId: string;
  role: InviteRole;
  ownerName: string;
  ownerId: string;
  countries: string[];
  startDate: string;
  endDate: string;
  /** "expired" links show a message instead of a join button. */
  status: "ok" | "expired";
  /** Group trips (phase 5.6): the group's name and step; dates and countries may not be chosen yet. */
  group: { name: string; stage: string; datesPicked: boolean } | null;
  /** How long links for this trip last, for the expired message. */
  linkLife: "24 hours" | "7 days";
}

/** What a join page shows. Null for unknown or revoked links. */
export async function inviteInfo(token: string, now = new Date()): Promise<InviteInfo | null> {
  if (!isInviteToken(token)) return null;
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
          creator: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });
  if (!invite || invite.revokedAt || (invite.role !== "editor" && invite.role !== "viewer")) return null;
  return {
    tripId: invite.trip.id,
    role: invite.role,
    ownerName: displayName(invite.trip.creator),
    ownerId: invite.trip.creator.id,
    countries: invite.trip.countries.map((c) => countryFlavor(c).name),
    startDate: toIsoDate(invite.trip.startDate),
    endDate: toIsoDate(invite.trip.endDate),
    status: expiresAt(invite.createdAt, invite.trip) <= now ? "expired" : "ok",
    group: invite.trip.groupStage
      ? { name: invite.trip.tripName, stage: invite.trip.groupStage, datesPicked: !!invite.trip.datesPickedAt }
      : null,
    linkLife: invite.trip.groupStage && !invite.trip.datesPickedAt ? "7 days" : "24 hours",
  };
}

/**
 * Adds the user to the trip by link. The owner just goes to the trip; an
 * existing member keeps the higher of their role and the link's. Throws
 * JoinError for dead, expired or full.
 */
export async function joinByToken(userId: string, token: string, now = new Date()): Promise<{ tripId: string; role: TripRole }> {
  const info = await inviteInfo(token, now);
  if (!info) throw new JoinError("dead", "This invite link has been turned off or reset. Ask the trip's owner for a new one");
  if (info.ownerId === userId) return { tripId: info.tripId, role: "owner" };
  const existing = await prisma.tripCollaborator.findUnique({
    where: { tripId_userId: { tripId: info.tripId, userId } },
    select: { role: true },
  });
  const current = isTripRole(existing?.role) ? existing.role : null;
  if (info.status === "expired" && !current) {
    throw new JoinError("expired", `This invite link has expired. Links last ${info.linkLife}, so ask the trip's owner for a new one`);
  }
  if (!current) {
    const members = await prisma.tripCollaborator.count({ where: { tripId: info.tripId, userId: { not: info.ownerId } } });
    if (members + 1 >= MAX_PEOPLE) {
      throw new JoinError("full", `This trip is full (${MAX_PEOPLE} people). Ask the owner to make room`);
    }
  }
  const role = roleAfterJoin(current, info.role);
  await prisma.$transaction([
    // Rejoining clears "removed" or "left" (phase 5.7).
    prisma.tripDeparture.deleteMany({ where: { tripId: info.tripId, userId } }),
    prisma.tripCollaborator.upsert({
      where: { tripId_userId: { tripId: info.tripId, userId } },
      create: { tripId: info.tripId, userId, role },
      update: { role },
    }),
    prisma.trip.update({ where: { id: info.tripId }, data: { isCollaborative: true } }),
    ...(info.group && !current ? [prisma.tripActivity.create({ data: { tripId: info.tripId, userId, kind: "joined" } })] : []),
  ]);
  return { tripId: info.tripId, role };
}

/** Owner changes a member between editor and viewer. False if they aren't a member. */
export async function setMemberRole(tripId: string, memberId: string, role: InviteRole): Promise<boolean> {
  const { count } = await prisma.tripCollaborator.updateMany({ where: { tripId, userId: memberId }, data: { role } });
  return count > 0;
}

/**
 * Removes a member (the owner removing someone, or someone leaving). Phase
 * 5.7: remembers which, so their link says "You're no longer on this trip" or
 * "You left this trip" rather than asking for an invite.
 */
export async function removeMember(tripId: string, memberId: string, reason: "removed" | "left"): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.tripCollaborator.deleteMany({ where: { tripId, userId: memberId } });
    if (count === 0) return false;
    await tx.tripDeparture.upsert({
      where: { tripId_userId: { tripId, userId: memberId } },
      create: { tripId, userId: memberId, reason },
      update: { reason, createdAt: new Date() },
    });
    return true;
  });
}

/** Invite tokens are kept for deleted trips only as SHA-256 hex (phase 5.7). */
export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface DeletedInvite {
  tripName: string;
  deletedBy: string;
  deletedAt: string;
  /** The person opening the link was on the trip (they get the details). */
  wasMember: boolean;
}

/** An invite link to a trip that was deleted (phase 5.7). Null for anything else. */
export async function deletedTripForInvite(token: string, userId: string | null): Promise<DeletedInvite | null> {
  if (!isInviteToken(token)) return null;
  const record = await prisma.deletedTrip.findFirst({ where: { inviteTokenHashes: { has: hashInviteToken(token) } } });
  if (!record) return null;
  return {
    tripName: record.tripName,
    deletedBy: record.organizerFirstName,
    deletedAt: record.deletedAt.toISOString(),
    wasMember: !!userId && record.memberIds.includes(userId),
  };
}

/**
 * Hands the trip to an editor: they become owner, the old owner stays on as
 * an editor. Their own sliders, votes and comments stay with them.
 */
export async function transferOwnership(tripId: string, ownerId: string, newOwnerId: string): Promise<boolean> {
  if (newOwnerId === ownerId) return false;
  return prisma.$transaction(async (tx) => {
    const target = await tx.tripCollaborator.findUnique({
      where: { tripId_userId: { tripId, userId: newOwnerId } },
      select: { role: true },
    });
    if (target?.role !== "editor") return false;
    const { count } = await tx.trip.updateMany({ where: { id: tripId, createdBy: ownerId }, data: { createdBy: newOwnerId } });
    if (count === 0) return false;
    await tx.tripCollaborator.delete({ where: { tripId_userId: { tripId, userId: newOwnerId } } });
    await tx.tripCollaborator.upsert({
      where: { tripId_userId: { tripId, userId: ownerId } },
      create: { tripId, userId: ownerId, role: "editor" },
      update: { role: "editor" },
    });
    return true;
  });
}
