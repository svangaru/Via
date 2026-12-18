import { prisma } from "@via/db/client";
import { canConfirmPlan, canUndoConfirm } from "@via/core/roles";
import { firstName, stillWriting } from "@via/core/plan-status";
import { HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";

/**
 * "Use this plan" (phase 5.7). A confirmed trip's active plan is its current
 * version (itineraries.isActive): every slot change, day redo, swap or version
 * switch makes a new current version, so it stays the active plan without a
 * pointer of its own. Prisma bypasses RLS, so roles are checked here.
 */

export interface PlanStatus {
  confirmed: boolean;
  /** First name of who confirmed it, and when (UTC ISO). */
  by: string | null;
  at: string | null;
}

export async function loadPlanStatus(trip: { status: string; confirmedAt: Date | null; confirmedBy: string | null }): Promise<PlanStatus> {
  if (trip.status !== "confirmed") return { confirmed: false, by: null, at: null };
  const user = trip.confirmedBy
    ? await prisma.user.findUnique({ where: { id: trip.confirmedBy }, select: { name: true, email: true } })
    : null;
  return { confirmed: true, by: user ? firstName(user) : null, at: trip.confirmedAt?.toISOString() ?? null };
}

/** Throws 409 while Claude is still writing the trip's current version (phase 5.7 instant plans). */
export async function assertNotWriting(tripId: string, now = new Date()): Promise<void> {
  const active = await prisma.itinerary.findFirst({ where: { tripId, isActive: true }, select: { writingSince: true } });
  if (stillWriting(active?.writingSince, now)) {
    throw new HttpError(409, "Still writing the details of this plan. Try again in a minute");
  }
}

/**
 * Which of the three plans the current version came from: the newest pick,
 * if its itinerary is the newest generated (non-edit) version. Edits keep the
 * pick; a later regenerate without a pick doesn't.
 */
async function sourceOption(tripId: string): Promise<{ optionId: string; variant: string } | null> {
  const [pick, generated] = await Promise.all([
    prisma.itineraryOption.findFirst({
      where: { tripId, chosen: true, itineraryId: { not: null } },
      orderBy: { decidedAt: "desc" },
      select: { id: true, variant: true, itineraryId: true },
    }),
    prisma.itinerary.findFirst({
      where: { tripId, generationSource: { not: "edit" } },
      orderBy: { generatedAt: "desc" },
      select: { id: true },
    }),
  ]);
  return pick && generated && pick.itineraryId === generated.id ? { optionId: pick.id, variant: pick.variant } : null;
}

async function activeVersionId(tripId: string): Promise<string | null> {
  return (await prisma.itinerary.findFirst({ where: { tripId, isActive: true }, select: { id: true } }))?.id ?? null;
}

/**
 * The plan_confirmations row for a confirm, undo or switch: phase 9's
 * preference signal, and the group feed's entry (merged in by loadFeedRows,
 * so trip_activity's kinds stay as they are).
 */
async function confirmationRow(tripId: string, userId: string, action: "confirm" | "undo" | "switch", itineraryId: string | null) {
  const option = await sourceOption(tripId);
  return prisma.planConfirmation.create({
    data: { tripId, userId, action, itineraryId, optionId: option?.optionId ?? null, variant: option?.variant ?? null },
  });
}

/** Logs a version switch on a confirmed trip. Never throws: the switch has happened. */
export async function logPlanSwitch(tripId: string, userId: string, itineraryId: string) {
  try {
    await confirmationRow(tripId, userId, "switch", itineraryId);
  } catch (err) {
    console.error("[plan confirmations] could not log:", err instanceof Error ? err.message : err);
  }
}

/** Marks the trip as the plan. Owner and editors; the organizer only on group trips. */
export async function confirmPlan(userId: string, tripId: string): Promise<{ itineraryId: string }> {
  const trip = await loadTripAs(userId, tripId, "viewer");
  if (!canConfirmPlan(trip.role, !!trip.groupStage)) {
    throw new HttpError(403, trip.groupStage ? "On a group trip the organizer confirms the plan" : "Only the owner and editors can confirm the plan");
  }
  if (trip.status === "completed") throw new HttpError(409, "This trip is over");
  await assertNotWriting(tripId);
  const itineraryId = await activeVersionId(tripId);
  if (!itineraryId) throw new HttpError(409, "There's no plan to confirm yet");
  const option = await sourceOption(tripId);
  await prisma.$transaction([
    prisma.trip.update({ where: { id: tripId }, data: { status: "confirmed", confirmedAt: new Date(), confirmedBy: userId } }),
    prisma.planConfirmation.create({
      data: { tripId, userId, action: "confirm", itineraryId, optionId: option?.optionId ?? null, variant: option?.variant ?? null },
    }),
  ]);
  return { itineraryId };
}

/** Back to planning. Owner only. */
export async function undoConfirm(userId: string, tripId: string): Promise<void> {
  const trip = await loadTripAs(userId, tripId, "viewer");
  if (!canUndoConfirm(trip.role)) throw new HttpError(403, "Only the trip's owner can undo this");
  if (trip.status !== "confirmed") throw new HttpError(409, "This trip isn't confirmed");
  const [option, itineraryId] = await Promise.all([sourceOption(tripId), activeVersionId(tripId)]);
  await prisma.$transaction([
    prisma.trip.update({ where: { id: tripId }, data: { status: "planning", confirmedAt: null, confirmedBy: null } }),
    prisma.planConfirmation.create({
      data: { tripId, userId, action: "undo", itineraryId, optionId: option?.optionId ?? null, variant: option?.variant ?? null },
    }),
  ]);
}
