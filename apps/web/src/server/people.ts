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
  /** Live invite tokens, for the owner only. */
  invites: Record<InviteRole, string | null> | null;
}

const displayName = (u: { name: string | null; email: string }) => u.name?.trim() || u.email.split("@")[0];

export async function loadPeople(tripId: string, userId: string, myRole: TripRole): Promise<People> {
  const trip = await prisma.trip.findUniqueOrThrow({
    where: { id: tripId },
    select: {
      creator: { select: { id: true, name: true, email: true, image: true } },
      collaborators: {
        orderBy: { joinedAt: "asc" },
        select: { role: true, user: { select: { id: true, name: true, email: true, image: true } } },
      },
      invites: myRole === "owner" ? { where: { revokedAt: null }, select: { role: true, token: true } } : false,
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
  const invites =
    myRole === "owner"
      ? {
          editor: trip.invites?.find((i) => i.role === "editor")?.token ?? null,
          viewer: trip.invites?.find((i) => i.role === "viewer")?.token ?? null,
        }
      : null;
  return { myRole, members, invites };
}

/** A new link for the role; the old one stops working. Returns the token. */
export async function resetInvite(tripId: string, ownerId: string, role: InviteRole): Promise<string> {
  const token = randomBytes(16).toString("hex");
  await prisma.$transaction([
    prisma.tripInvite.updateMany({ where: { tripId, role, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.tripInvite.create({ data: { tripId, role, token, createdBy: ownerId } }),
  ]);
  return token;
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
}

/** What a join page shows. Null for unknown or revoked links. */
export async function inviteInfo(token: string): Promise<InviteInfo | null> {
  if (!isInviteToken(token)) return null;
  const invite = await prisma.tripInvite.findUnique({
    where: { token },
    select: {
      role: true,
      revokedAt: true,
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
  };
}

/**
 * Adds the user to the trip by link. The owner just goes to the trip; an
 * existing member keeps the higher of their role and the link's.
 */
export async function joinByToken(userId: string, token: string): Promise<{ tripId: string; role: TripRole } | null> {
  const info = await inviteInfo(token);
  if (!info) return null;
  if (info.ownerId === userId) return { tripId: info.tripId, role: "owner" };
  const existing = await prisma.tripCollaborator.findUnique({
    where: { tripId_userId: { tripId: info.tripId, userId } },
    select: { role: true },
  });
  const current = isTripRole(existing?.role) ? existing.role : null;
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
