import { persistItinerary, replaceDraftWithText, finishDraft } from "@via/db/persist";
import { mergeWrittenDays } from "@via/ml/draft";
import type { Itinerary } from "@via/core/itinerary/schema";
import type { EventContext, ExperienceContext } from "@via/core/types";
import type { GenerateResult } from "./generate";

/**
 * Instant plans (phase 5.7). `generate` runs the planner and Claude
 * (generateItinerary); when Claude is about to write, it hands over the
 * planner's itinerary, which is saved at once as the trip's current version
 * with a writing marker (`onDrafted` lets the route send the traveler to it).
 * Claude's text then replaces the draft in place, keeping the same days and
 * places; if Claude fails, the draft stays as the trip's itinerary.
 * Without a draft (mock, cache hit, no pick) the result is saved as before.
 *
 * Imports only packages, so end-to-end scripts can drive it with a stub writer.
 */
export class DraftKeptError extends Error {
  constructor(
    public draftId: string,
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : "Writing failed");
  }
}

export async function writeTrip(params: {
  tripId: string;
  experiences: ExperienceContext[];
  events: EventContext[];
  generate: (onDraft: ((draft: Itinerary) => Promise<void>) | undefined) => Promise<GenerateResult>;
  /** Whether a draft may be shown first (a pick of one of the three plans). */
  instant: boolean;
  /** After the trip's version is first saved (draft or final): link the pick, move the group on. */
  afterSave: (itineraryId: string) => Promise<void>;
  onDrafted?: (itineraryId: string) => void;
}): Promise<{ itineraryId: string; result: GenerateResult; drafted: boolean }> {
  const { tripId, experiences, events } = params;
  let draftId: string | null = null;
  let draftDays: Itinerary | null = null;

  const onDraft = params.instant
    ? async (draft: Itinerary) => {
        draftDays = draft;
        draftId = await persistItinerary({
          tripId,
          itinerary: draft,
          modelVersion: "planner",
          generationSource: "planner",
          rawPrompt: "",
          rawResponse: "[draft] Claude is writing the details",
          experiences,
          events,
          writing: true,
        });
        await params.afterSave(draftId);
        params.onDrafted?.(draftId);
      }
    : undefined;

  let result: GenerateResult;
  try {
    result = await params.generate(onDraft);
  } catch (err) {
    if (draftId) {
      await finishDraft(draftId).catch(() => undefined);
      throw new DraftKeptError(draftId, err);
    }
    throw err;
  }

  if (draftId && draftDays) {
    try {
      const merged = mergeWrittenDays(draftDays, result.itinerary);
      await replaceDraftWithText({
        itineraryId: draftId,
        itinerary: merged.days,
        modelVersion: merged.aligned ? (result.model ?? result.source) : "planner",
        generationSource: merged.aligned ? result.source : "planner",
        rawPrompt: result.rawPrompt,
        rawResponse: merged.aligned ? result.rawResponse : `[planner kept] written days did not line up\n${result.rawResponse}`,
        experiences,
        events,
      });
    } catch (err) {
      await finishDraft(draftId).catch(() => undefined);
      throw new DraftKeptError(draftId, err);
    }
    return { itineraryId: draftId, result, drafted: true };
  }

  const itineraryId = await persistItinerary({
    tripId,
    itinerary: result.itinerary,
    modelVersion: result.model ?? result.source,
    generationSource: result.source,
    rawPrompt: result.rawPrompt,
    rawResponse: result.rawResponse,
    experiences,
    events,
  });
  await params.afterSave(itineraryId);
  return { itineraryId, result, drafted: false };
}
