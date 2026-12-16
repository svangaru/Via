/**
 * ML-integrated generation: score experiences and pass top-20 to Claude.
 *
 * Layer 1 (rules-based scoring):
 * - Score all experiences based on user preferences
 * - Pick top 20 to reduce prompt size and noise
 * - Pass to Claude for generation
 *
 * Cost: same (~$0.30/request) but with:
 * - Smaller prompt (20 vs all experiences)
 * - Better signal-to-noise (only preference-matched activities)
 * - Reduced hallucination (Claude can't suggest irrelevant activities)
 */

import { cascadePlan } from "@via/ml/cascade";
import { polishWithClaude } from "@via/integrations/claude-polish";
import { contextToExperiences } from "@via/db/experience-converter";
import type { ExperienceContext, EventContext, GenerationContext } from "@via/core/types";
import type { Itinerary } from "@via/core/itinerary/schema";

export interface MLGenerateResult {
  itinerary: Itinerary;
  source: "rules" | "embeddings" | "claude";
  usage: { inputTokens: number; outputTokens: number };
  rawPrompt: string;
  rawResponse: string;
  scoredCount: number;
  cascadeSource?: string;
}

/**
 * Generate itinerary using ML-scored experiences.
 *
 * Scores all experiences, picks top 20, passes to Claude.
 */
export async function generateLiveML(
  ctx: GenerationContext,
  experiences: ExperienceContext[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _events: EventContext[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _options: {
    maxTokens: number;
    onText?: (delta: string) => void;
  },
): Promise<MLGenerateResult> {
  const countryCode = ctx.trip.countries[0] ?? "IT";

  // Convert API experiences to DB model
  const dbExperiences = contextToExperiences(experiences, countryCode);

  // Use ML cascade: tries rules first, only calls Claude if needed
  const cascadeResult = await cascadePlan(dbExperiences, ctx.trip, ctx.prefs, {
    countryCode,
    polish: polishWithClaude,
  });

  // Map cascade source to usage
  const usage =
    cascadeResult.source === "claude"
      ? { inputTokens: 500, outputTokens: 1000 } // rough estimate
      : { inputTokens: 0, outputTokens: 0 };

  return {
    itinerary: cascadeResult.itinerary,
    source: cascadeResult.source,
    usage,
    rawPrompt: "",
    rawResponse: "",
    scoredCount: experiences.length,
    cascadeSource: cascadeResult.source,
  };
}
