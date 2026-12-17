import { randomBytes } from "node:crypto";
import { prisma } from "@via/db/client";
import { toIsoDate } from "@via/core/dates";
import { countryFlavor } from "@via/core/constants";
import { isInviteToken, isTripRole, roleAfterJoin, type InviteRole, type TripRole } from "@via/core/roles";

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

/** Invite links stop working this long after they're made (decided Dec 17, 2026). */
export const INVITE_TTL_MS = 24 * 60 * 60 * 1000;
/** Most people on one trip, owner included (decided Dec 17, 2026). */
export const MAX_PEOPLE = 12;

const expiresAt = (createdAt: Date) => new Date(createdAt.getTime() + INVITE_TTL_MS);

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
      creator: { select: { id: true, name: true, email: true, image: true } },
      collaborators: {
        orderBy: { joinedAt: "asc" },
        select: { role: true, user: { select: { id: true, name: true, email: true, image: true } } },
      },
      invites:
        myRole === "owner"
          ? {
              where: { revokedAt: null, createdAt: { gt: new Date(Date.now() - INVITE_TTL_MS) } },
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
    const i = trip.invites?.find((x) => x.role === role);
    return i ? { token: i.token, expiresAt: expiresAt(i.createdAt).toISOString() } : null;
  };
  const invites = myRole === "owner" ? { editor: live("editor"), viewer: live("viewer") } : null;
  return { myRole, members, invites, maxPeople: MAX_PEOPLE };
}

/** A new link for the role, good for 24 hours; the old one stops working. */
export async function resetInvite(tripId: string, ownerId: string, role: InviteRole): Promise<LiveInvite> {
  const token = randomBytes(16).toString("hex");
  const [, created] = await prisma.$transaction([
    prisma.tripInvite.updateMany({ where: { tripId, role, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.tripInvite.create({ data: { tripId, role, token, createdBy: ownerId }, select: { createdAt: true } }),
  ]);
  return { token, expiresAt: expiresAt(created.createdAt).toISOString() };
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
          countries: true,
          startDate: true,
          endDate: true,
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
    status: expiresAt(invite.createdAt) <= now ? "expired" : "ok",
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
    throw new JoinError("expired", "This invite link has expired. Links last 24 hours, so ask the trip's owner for a new one");
  }
  if (!current) {
    const members = await prisma.tripCollaborator.count({ where: { tripId: info.tripId, userId: { not: info.ownerId } } });
    if (members + 1 >= MAX_PEOPLE) {
      throw new JoinError("full", `This trip is full (${MAX_PEOPLE} people). Ask the owner to make room`);
    }
  }
  const role = roleAfterJoin(current, info.role);
  await prisma.$transaction([
    prisma.tripCollaborator.upsert({
      where: { tripId_userId: { tripId: info.tripId, userId } },
      create: { tripId: info.tripId, userId, role },
      update: { role },
    }),
    prisma.trip.update({ where: { id: info.tripId }, data: { isCollaborative: true } }),
  ]);
  return { tripId: info.tripId, role };
}

/** Owner changes a member between editor and viewer. False if they aren't a member. */
export async function setMemberRole(tripId: string, memberId: string, role: InviteRole): Promise<boolean> {
  const { count } = await prisma.tripCollaborator.updateMany({ where: { tripId, userId: memberId }, data: { role } });
  return count > 0;
}

/** Removes a member (the owner removing someone, or someone leaving). */
export async function removeMember(tripId: string, memberId: string): Promise<boolean> {
  const { count } = await prisma.tripCollaborator.deleteMany({ where: { tripId, userId: memberId } });
  return count > 0;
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
