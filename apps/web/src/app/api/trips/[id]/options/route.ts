import { randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { groupPlanning, withoutVotedOut, planningTrip } from "@/server/group";
import { dbToTripInput } from "@via/db/trip-mapping";
import { cachedGroundingContext } from "@via/integrations/cache";
import { dismissOptionSets, saveOptions } from "@via/db/options";
import { prisma } from "@via/db/client";
import { planCard, planOptions, storablePlan } from "@via/ml/options";
import { summarizeOptions } from "@via/integrations/option-summary";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  /** Sets the traveler turned down this session ("None of these"). */
  dismiss: z.array(z.string().uuid()).max(20).default([]),
});

/**
 * Up to three plans for the trip, built by the planner alone (no Claude, so
 * this costs nothing and isn't rate-limited). Cards come back in a random
 * order; every plan shown is stored with its position.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const { dismiss } = bodySchema.parse(await req.json().catch(() => ({})));

    const trip = await loadTripAs(userId, params.id, "editor");

    const exclude = await dismissOptionSets({ tripId: params.id, userId, requestIds: dismiss });
    const group = await groupPlanning(params.id, trip.preferences);
    const tripInput = planningTrip(dbToTripInput(trip, trip.preferences), group);
    const prefs = group.prefs;
    const { experiences, events } = await cachedGroundingContext(tripInput.countries, tripInput.startDate, tripInput.endDate);

    const options = planOptions(
      { trip: tripInput, prefs, experiences: withoutVotedOut(experiences, group.out), events, votes: group.votes },
      exclude,
    );
    if (options.length === 0) {
      throw new HttpError(
        409,
        exclude.length
          ? "Those are all the routes we can find for these settings. Change your dates, cities or sliders to see others"
          : "No places to plan with for this trip yet",
      );
    }

    // Fisher–Yates with crypto randomness: position bias is checked on /admin/usage.
    const order = options.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const shown = order.map((i) => options[i]);

    const cards = shown.map((o) => planCard(o.plan, prefs));
    const requestId = randomUUID();
    // One cheap Haiku call for all cards (fact lines if it's off or slow), alongside the save.
    const [ids, { lines }] = await Promise.all([saveOptions({
      tripId: params.id,
      userId,
      requestId,
      options: shown.map((o, position) => ({
        variant: o.variant,
        settings: o.settings,
        signature: o.plan.signature,
        plan: JSON.parse(JSON.stringify(storablePlan(o.plan))),
        shownPosition: position,
      })),
    }), summarizeOptions(cards, { userId, tripId: params.id })]);

    if (trip.groupStage) {
      // Group trips (phase 5.6): the group votes on these cards on the group page.
      await prisma.trip.update({ where: { id: params.id }, data: { groupStage: "plan" } });
      await prisma.tripActivity.create({ data: { tripId: params.id, userId, kind: "routes_ready" } });
    }

    return NextResponse.json({
      group: !!trip.groupStage,
      requestId,
      options: shown.map((o, i) => ({ id: ids[i], card: cards[i], summary: lines[i] ?? null })),
    });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
