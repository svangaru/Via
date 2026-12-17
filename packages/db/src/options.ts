/**
 * Plans shown to a traveler and the one they picked (phase 4.5).
 * Plans are stored as JSON; @via/ml owns their shape, so this package never
 * imports it.
 */

import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "./client";

export interface NewOption {
  variant: string;
  settings: Prisma.InputJsonValue;
  signature: string;
  plan: Prisma.InputJsonValue;
  shownPosition: number;
}

/** Saves one request's options; returns their ids in the order given. */
export async function saveOptions(params: {
  tripId: string;
  userId: string;
  requestId: string;
  options: NewOption[];
}): Promise<string[]> {
  const rows = params.options.map((o) => ({
    id: randomUUID(),
    tripId: params.tripId,
    userId: params.userId,
    requestId: params.requestId,
    ...o,
  }));
  await prisma.itineraryOption.createMany({ data: rows });
  return rows.map((r) => r.id);
}

/**
 * "None of these": marks the traveler's own sets dismissed and returns every
 * signature in them, so the next set can leave those plans out. Ids that
 * aren't this traveler's sets on this trip are ignored.
 */
export async function dismissOptionSets(params: {
  tripId: string;
  userId: string;
  requestIds: string[];
}): Promise<string[]> {
  if (params.requestIds.length === 0) return [];
  const where = {
    tripId: params.tripId,
    userId: params.userId,
    requestId: { in: params.requestIds },
    chosen: false,
  };
  const rows = await prisma.itineraryOption.findMany({ where, select: { signature: true } });
  await prisma.itineraryOption.updateMany({
    where: { ...where, dismissed: false },
    data: { dismissed: true, decidedAt: new Date() },
  });
  return [...new Set(rows.map((r) => r.signature))];
}

export interface StoredOption {
  id: string;
  requestId: string;
  variant: string;
  plan: unknown;
}

/**
 * Records a pick: the option becomes the chosen one of its set (a retry after
 * a failed generation may pick again), with the time from shown to picked.
 * Null when the option isn't this traveler's on this trip.
 */
export async function chooseOption(params: {
  optionId: string;
  tripId: string;
  userId: string;
}): Promise<StoredOption | null> {
  const row = await prisma.itineraryOption.findFirst({
    where: { id: params.optionId, tripId: params.tripId, userId: params.userId },
  });
  if (!row) return null;
  const now = new Date();
  await prisma.$transaction([
    prisma.itineraryOption.updateMany({
      where: { requestId: row.requestId, id: { not: row.id } },
      data: { chosen: false, decidedAt: now },
    }),
    prisma.itineraryOption.update({
      where: { id: row.id },
      data: {
        chosen: true,
        dismissed: false,
        decidedAt: now,
        timeToChooseMs: row.timeToChooseMs ?? now.getTime() - row.createdAt.getTime(),
      },
    }),
  ]);
  return { id: row.id, requestId: row.requestId, variant: row.variant, plan: row.plan };
}

/** Links the picked option to the itinerary written from it. */
export async function linkOptionItinerary(optionId: string, itineraryId: string): Promise<void> {
  await prisma.itineraryOption.update({ where: { id: optionId }, data: { itineraryId } });
}

export interface OptionStats {
  /** Sets with a pick. */
  picks: number;
  /** "None of these" sets. */
  dismissedSets: number;
  /** Sets shown and left without a decision. */
  openSets: number;
  /** Per variant: times shown in a set that got a pick, and wins. */
  variants: { variant: string; shown: number; wins: number }[];
  /** Per shown position: wins, among sets with three options. */
  positions: { position: number; wins: number }[];
  /** Median time from shown to picked, ms. */
  medianTimeToChooseMs: number | null;
}

/** For /admin/usage: does a variant or a card position win more than its share? */
export async function optionStats(): Promise<OptionStats> {
  const [sets, variants, positions, median] = await Promise.all([
    prisma.$queryRaw<{ picks: bigint; dismissed: bigint; open: bigint }[]>`
      SELECT
        count(*) FILTER (WHERE picked)                  AS picks,
        count(*) FILTER (WHERE dismissed AND NOT picked) AS dismissed,
        count(*) FILTER (WHERE NOT picked AND NOT dismissed) AS open
      FROM (
        SELECT "requestId", bool_or("chosen") AS picked, bool_and("dismissed") AS dismissed
        FROM "itinerary_options" GROUP BY "requestId"
      ) s`,
    prisma.$queryRaw<{ variant: string; shown: bigint; wins: bigint }[]>`
      SELECT o."variant", count(*) AS shown, count(*) FILTER (WHERE o."chosen") AS wins
      FROM "itinerary_options" o
      WHERE o."requestId" IN (SELECT "requestId" FROM "itinerary_options" WHERE "chosen")
      GROUP BY o."variant" ORDER BY o."variant"`,
    prisma.$queryRaw<{ position: number; wins: bigint }[]>`
      SELECT o."shownPosition" AS position, count(*) AS wins
      FROM "itinerary_options" o
      WHERE o."chosen"
        AND (SELECT count(*) FROM "itinerary_options" x WHERE x."requestId" = o."requestId") = 3
      GROUP BY o."shownPosition" ORDER BY o."shownPosition"`,
    prisma.$queryRaw<{ median: number | null }[]>`
      SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY "timeToChooseMs")::float8 AS median
      FROM "itinerary_options" WHERE "chosen" AND "timeToChooseMs" IS NOT NULL`,
  ]);
  return {
    picks: Number(sets[0]?.picks ?? 0),
    dismissedSets: Number(sets[0]?.dismissed ?? 0),
    openSets: Number(sets[0]?.open ?? 0),
    variants: variants.map((v) => ({ variant: v.variant, shown: Number(v.shown), wins: Number(v.wins) })),
    positions: positions.map((p) => ({ position: Number(p.position), wins: Number(p.wins) })),
    medianTimeToChooseMs: median[0]?.median ?? null,
  };
}
