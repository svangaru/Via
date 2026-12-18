import { z } from "zod";
import { HttpError } from "@/server/session";
import { findDay, loadFlex, replaceDays } from "@/server/flex";
import { isAdminUser } from "@/server/admin";
import { resolveEngine } from "@/server/itinerary/generate";
import { saveEditedVersion, logPlanChanges, type PlanChangeRecord } from "@via/db/persist";
import {
  isFreeTime,
  localDate,
  localMinutes,
  markSkipped,
  moveSlot,
  moveTargets,
  putPlace,
  putSlot,
  replanRestOfDay,
  slotAlternatives,
  usedNames,
} from "@via/ml/flex";
import { redoSlotLive } from "@via/integrations/slot-redo";
import { saveProposal, takeProposal } from "@/server/proposals";
import { assertWithinQuota, QuotaExceededError } from "@via/integrations/guardrails";
import { logGeneration } from "@via/integrations/usage";
import { NO_USAGE } from "@via/integrations/pricing";
import { distanceKm } from "@via/ml/planner";
import { daysBetween } from "@via/core/dates";

const slotName = z.enum(["morning", "afternoon", "evening"]);
const target = { dayNumber: z.number().int().positive(), slot: slotName };

export const slotActionSchema = z.discriminatedUnion("action", [
  /** 2–3 places that could take the slot (no change saved). */
  z.object({
    action: z.literal("alternatives"),
    ...target,
    exclude: z.array(z.string()).max(30).default([]),
    /** "Raining" in the Today view (phase 5.7): indoor places only. */
    indoorOnly: z.boolean().default(false),
  }),
  /** Put one of them in. Free: no Claude, no quota. */
  z.object({
    action: z.literal("swap"),
    ...target,
    to: z.string().min(1).max(200),
    reason: z.enum(["didnt_want", "missed", "weather"]).default("didnt_want"),
  }),
  /** "Something else": Haiku redoes just this slot. Counts as a day redo. */
  z.object({
    action: z.literal("redo"),
    ...target,
    turnedDown: z.array(z.string()).max(30).default([]),
    /** Phase 5.7 Today view: what the traveler wants, in their words. */
    note: z.string().max(200).optional(),
    /** Phase 5.7 Today view: show the change first; accept it with redo_accept. */
    preview: z.boolean().default(false),
  }),
  /** Save a redo shown with preview (it's kept on the server, so what's saved is what was shown). */
  z.object({ action: z.literal("redo_accept"), dayNumber: z.number().int().positive(), proposalId: z.string().uuid() }),
  /** "I missed this". */
  z.object({ action: z.literal("skip"), ...target }),
  /** Move a missed slot to a free slot on a later day. */
  z.object({ action: z.literal("move"), ...target, toDay: z.number().int().positive(), toSlot: slotName }),
  /** "Re-plan the rest of today": preview first, then accept with the same time. */
  z.object({ action: z.literal("replan"), dayNumber: z.number().int().positive(), at: z.string().datetime(), accept: z.boolean().default(false) }),
]);

const label = { morning: "morning", afternoon: "afternoon", evening: "evening" } as const;

export type SlotAction = z.infer<typeof slotActionSchema>;

/**
 * Slot-level changes (phase 5.5), shared by the route and the end-to-end test.
 * Editors and the owner only: viewers get 403 from loadTripAs whatever the
 * page shows. Every saved change is a new itinerary version (the traveler can
 * switch back) and a plan_changes row. Returns the JSON body for the client.
 */
export async function runSlotAction(userId: string, tripId: string, body: SlotAction, started = Date.now()): Promise<Record<string, unknown>> {
  const f = await loadFlex(userId, tripId);
  const days = f.active.days;
  const day = findDay(days, body.dayNumber);
  const used = usedNames(days);

  const save = async (next: typeof days, changed: number[], note: string, log: Omit<PlanChangeRecord, "tripId" | "userId" | "itineraryId">[]) => {
    const versionId = await saveEditedVersion({
      tripId: tripId,
      baseItineraryId: f.active.itineraryId,
      days: next,
      changedDays: changed,
      changeNote: note,
      experiences: f.allExperiences,
      events: f.events,
    });
    await logPlanChanges(log.map((l) => ({ ...l, tripId: tripId, userId, itineraryId: versionId })));
    return versionId;
  };

  switch (body.action) {
    case "alternatives": {
      const current = f.catalog.get(day[body.slot].activity);
      const alternatives = slotAlternatives({ day, slot: body.slot, scored: f.scored, used, count: 3, exclude: body.exclude, near: current ?? null, indoorOnly: body.indoorOnly });
      return ({ alternatives });
    }

    case "swap": {
      const old = day[body.slot];
      // Only a real alternative: same city, suits the slot, not in the trip.
      const allowed = slotAlternatives({ day, slot: body.slot, scored: f.scored, used, count: Number.MAX_SAFE_INTEGER });
      const place = allowed.some((a) => a.name === body.to) ? f.catalog.get(body.to) : undefined;
      if (!place) throw new HttpError(409, "That place can't go in this slot any more. Reload to see current options");
      const updated = putPlace(day, body.slot, place);
      const versionId = await save(replaceDays(days, updated), [day.day_number], `Day ${day.day_number} ${label[body.slot]}: ${old.activity} → ${place.name}`, [
        { dayNumber: day.day_number, slot: body.slot, kind: "swap", reason: body.reason, oldPlace: old.activity, newPlace: place.name },
      ]);
      return ({ day: updated, versionId });
    }

    case "redo": {
      try {
        await assertWithinQuota(userId, "day", { unlimited: await isAdminUser(userId) });
      } catch (err) {
        if (err instanceof QuotaExceededError) {
          await logGeneration({ userId, tripId: tripId, kind: "day", engine: "live", source: "none", status: "rate_limited", latencyMs: Date.now() - started });
        }
        throw err;
      }
      const old = day[body.slot];
      const turnedDown = [old.activity, ...body.turnedDown];
      const near = f.catalog.get(old.activity) ?? f.scored.find((p) => p.city === day.city) ?? null;
      // Wider than the alternatives: any time of day, and places up to 60 km away (day trips).
      const candidates = f.scored
        .filter((p) => !used.has(p.name) && !turnedDown.includes(p.name))
        .filter((p) => p.city === day.city || (near && distanceKm(near, p) <= 60))
        .slice(0, 25);
      const engine = resolveEngine("live", daysBetween(f.tripInput.startDate, f.tripInput.endDate));

      let content: typeof old;
      let source: "claude" | "mock" = "mock";
      let status: "ok" | "fallback" = "ok";
      let model: string | null = null;
      let usage = NO_USAGE;
      let costUsdMicros = 0;
      const fallback = () => {
        const p = candidates[0];
        return p
          ? { activity: p.name, location: p.city, duration_hours: p.hours, cost_usd: p.cost_usd, tips: p.description }
          : { activity: `Free time in ${day.city}`, location: day.city, duration_hours: old.duration_hours || 3, cost_usd: 0, tips: "" };
      };
      if (engine === "live") {
        try {
          const r = await redoSlotLive({ day, slot: body.slot, candidates, turnedDown, note: body.note, audit: { userId, tripId: tripId } });
          content = r.slot;
          source = "claude";
          model = r.model;
          usage = r.usage;
          costUsdMicros = r.costUsdMicros;
        } catch (err) {
          console.error("[slot redo] Haiku failed, using the best catalog place:", err instanceof Error ? err.message : err);
          content = fallback();
          status = "fallback";
        }
      } else {
        content = fallback();
      }
      const updated = putSlot(day, body.slot, content);
      let versionId: string | null = null;
      let proposalId: string | null = null;
      if (body.preview) {
        proposalId = await saveProposal({
          tripId,
          userId,
          baseItineraryId: f.active.itineraryId,
          dayNumber: day.day_number,
          slot: body.slot,
          content,
          oldPlace: old.activity,
        });
      } else {
        versionId = await save(replaceDays(days, updated), [day.day_number], `Day ${day.day_number} ${label[body.slot]}: ${old.activity} → ${content.activity}`, [
          { dayNumber: day.day_number, slot: body.slot, kind: "slot_redo", reason: "didnt_want", oldPlace: old.activity, newPlace: content.activity },
        ]);
      }
      await logGeneration({
        userId,
        tripId: tripId,
        itineraryId: versionId ?? undefined,
        kind: "day",
        engine,
        source,
        status,
        model,
        usage,
        costUsdMicros,
        latencyMs: Date.now() - started,
      });
      return body.preview ? { proposal: { proposalId, slot: body.slot, before: old.activity, after: content } } : { day: updated, versionId };
    }

    case "redo_accept": {
      const p = await takeProposal(body.proposalId);
      if (!p || p.tripId !== tripId || p.userId !== userId || p.dayNumber !== day.day_number) {
        throw new HttpError(410, "That suggestion has expired. Ask again");
      }
      if (p.baseItineraryId !== f.active.itineraryId || day[p.slot].activity !== p.oldPlace) {
        throw new HttpError(409, "The plan changed since that suggestion. Ask again");
      }
      const updated = putSlot(day, p.slot, p.content);
      const versionId = await save(replaceDays(days, updated), [day.day_number], `Day ${day.day_number} ${label[p.slot]}: ${p.oldPlace} → ${p.content.activity}`, [
        { dayNumber: day.day_number, slot: p.slot, kind: "slot_redo", reason: "didnt_want", oldPlace: p.oldPlace, newPlace: p.content.activity },
      ]);
      return { day: updated, versionId };
    }

    case "skip": {
      const old = day[body.slot];
      if (isFreeTime(old)) throw new HttpError(400, "There's nothing planned in that slot");
      const updated = markSkipped(day, body.slot);
      const next = replaceDays(days, updated);
      const versionId = await save(next, [day.day_number], `Day ${day.day_number} ${label[body.slot]}: missed ${old.activity}`, [
        { dayNumber: day.day_number, slot: body.slot, kind: "skip", reason: "missed", oldPlace: old.activity, newPlace: null },
      ]);
      const place = f.catalog.get(old.activity);
      return ({
        day: updated,
        versionId,
        moveTargets: moveTargets(next, day.day_number, body.slot, f.catalog),
        // Nearby places open at that time, to fill the slot instead.
        replacements: slotAlternatives({ day: updated, slot: body.slot, scored: f.scored, used, count: 3, near: place ?? null }),
      });
    }

    case "move": {
      const targets = moveTargets(days, day.day_number, body.slot, f.catalog);
      if (!targets.some((t) => t.dayNumber === body.toDay && t.slot === body.toSlot)) {
        throw new HttpError(409, "That slot isn't free any more. Reload to see where it can go");
      }
      const toDay = findDay(days, body.toDay);
      const name = day[body.slot].activity;
      const moved = moveSlot(day, body.slot, toDay, body.toSlot, f.catalog);
      const versionId = await save(replaceDays(days, moved.from, moved.to), [day.day_number, toDay.day_number], `Moved ${name} to day ${toDay.day_number} ${label[body.toSlot]}`, [
        { dayNumber: toDay.day_number, slot: body.toSlot, kind: "move", reason: "missed", oldPlace: name, newPlace: name },
      ]);
      return ({ days: [moved.from, moved.to], versionId });
    }

    case "replan": {
      const zone = f.active.timezones[day.day_number] ?? "UTC";
      const at = new Date(body.at);
      if (Math.abs(Date.now() - at.getTime()) > 30 * 60_000) throw new HttpError(409, "That re-plan is out of date. Try again");
      if (localDate(at, zone) !== day.date) throw new HttpError(409, "You can only re-plan a day while it's happening");
      const scores = new Map(f.scored.map((p) => [p.name, p.score]));
      const plan = replanRestOfDay({ day, nowMinutes: localMinutes(at, zone), catalog: f.catalog, scores });
      if (!plan) throw new HttpError(409, "Today's plan is already over");
      const moved = plan.changes.filter((c) => c.kind !== "kept");
      if (!body.accept) return ({ preview: plan, at: body.at });
      if (moved.length === 0) return ({ day, versionId: f.active.itineraryId, unchanged: true });

      const slotOf = (name: string) => (["morning", "afternoon", "evening"] as const).find((s) => day[s].activity === name) ?? null;
      const log = [
        ...plan.changes
          .filter((c) => c.kind === "moved")
          .map((c) => ({ dayNumber: day.day_number, slot: c.slot, kind: "replan" as const, reason: "running_late" as const, oldPlace: c.after, newPlace: c.after })),
        ...plan.dropped.map((name) => ({ dayNumber: day.day_number, slot: slotOf(name), kind: "replan" as const, reason: "running_late" as const, oldPlace: name, newPlace: null })),
      ];
      const versionId = await save(replaceDays(days, plan.day), [day.day_number], `Day ${day.day_number}: re-planned the rest of the day`, log);
      return ({ day: plan.day, versionId });
    }
  }
}
