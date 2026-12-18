import { prisma } from "@via/db/client";
import { stillWriting } from "@via/core/plan-status";
import { HttpError } from "@/server/session";

/**
 * Phase 5.7 instant plans: while Claude writes the details of a planner draft
 * (itineraries.writingSince), changes to the plan wait. Throws 409.
 */
export async function assertNotWriting(tripId: string, now = new Date()): Promise<void> {
  const active = await prisma.itinerary.findFirst({ where: { tripId, isActive: true }, select: { writingSince: true } });
  if (stillWriting(active?.writingSince, now)) {
    throw new HttpError(409, "Still writing the details of this plan. Try again in a minute");
  }
}
