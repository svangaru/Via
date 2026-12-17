/**
 * One line per route card saying what sets it apart from the others
 * ("Two bases and the fewest moves: five slow nights in Rome").
 *
 * Claude Haiku writes the lines from the cards' facts (packages/integrations
 * option-summary). This file holds the pure parts: the prompt, the parser, and
 * a fact-based fallback used when Claude is off, slow or unusable.
 */

import type { PlanCard } from "./options";

export const SUMMARY_MAX_CHARS = 150;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Cities in route order, a repeated city (a return) shown once per visit. */
function cities(card: PlanCard): string[] {
  return card.stops.map((s) => s.city).filter((c, i, all) => i === 0 || all[i - 1] !== c);
}

function bases(card: PlanCard): number {
  return new Set(card.stops.map((s) => s.city)).size;
}

/** The city with the most nights. */
function longest(card: PlanCard): { city: string; nights: number } {
  const byCity = new Map<string, number>();
  for (const s of card.stops) byCity.set(s.city, (byCity.get(s.city) ?? 0) + s.nights);
  const [city, nights] = [...byCity.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  return { city, nights };
}

/** The facts Claude sees, one block per route. */
export function summaryPrompt(cards: PlanCard[]): string {
  const blocks = cards.map((c, i) => {
    const stops = c.stops
      .map((s) => `${s.city} ${s.nights > 0 ? plural(s.nights, "night") : "(fly home)"}${s.highlights.length ? ` [${s.highlights.join(", ")}]` : ""}`)
      .join("; ");
    return [
      `Route ${i + 1}: ${cities(c).join(" -> ")}`,
      `Stops: ${stops}`,
      `Bases (different cities slept in): ${bases(c)}; moves: ${c.moves}; travel between cities: ${Math.round(c.travelHours * 10) / 10} h; planned places: ${c.places}; est. cost per person: $${c.estCostUsd}`,
    ].join("\n");
  });
  return [
    `Here are ${cards.length} routes for the same ${cards[0]?.totalDays ?? 0}-day trip.`,
    "",
    blocks.join("\n\n"),
    "",
    `For each route write one line of at most 16 words (under 110 characters; longer lines get cut off) that tells a friend what sets it apart from the other${cards.length > 2 ? "s" : ""}: pace, number of bases, a city only it includes or lingers in, travel time or cost.`,
    "Make it conversational and a little quippy, like a well-travelled friend talking you through the options: a wry aside or a playful turn of phrase is welcome, but the difference must be clear and every fact (cities, nights, hours, places) must come from the list above. Never invent places, events or prices, and use the base and move counts exactly as given.",
    'Each line sits on its own shuffled card, so don\'t number or name the route ("Route 2", "This route"); lead with the point. Examples of the tone, from a different trip (don\'t reuse their wording): "One base, six nights: Kyoto gets your full attention and your suitcase gets a holiday." / "Swaps two Lisbon days for Porto\'s port cellars; the 3 h train is the price of admission."',
    'No emoji, no exclamation marks, no stock travel words like "perfect", "ideal", "unforgettable", "hidden gem" or "bucket list".',
    `Reply with only a JSON array of ${cards.length} strings, in route order.`,
  ].join("\n");
}

/** The array from Claude's reply, or null when it isn't one line per card. */
export function parseSummaries(text: string, count: number): string[] | null {
  const clean = text.replace(/```json|```/g, "").trim();
  const start = clean.indexOf("[");
  const end = clean.lastIndexOf("]");
  if (start === -1 || end <= start) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(clean.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== count) return null;
  const lines = parsed.map((l) =>
    typeof l === "string"
      ? l
          .replace(/\s+/g, " ")
          .trim()
          // Cards are shuffled and unnumbered: drop "Route 2:" / "Route 2 is" openers.
          .replace(/^(?:this route|route \d+)\s*(?:[:,–—-]\s*|is\s+)?/i, "")
          .replace(/^./, (c) => c.toUpperCase())
      : "",
  );
  if (lines.some((l) => l.length === 0)) return null;
  return lines.map((l) => (l.length > SUMMARY_MAX_CHARS ? `${l.slice(0, SUMMARY_MAX_CHARS - 1).trimEnd()}…` : l));
}

/**
 * Lines from the facts alone: what each card has most or least of compared
 * with the others (bases, travel, cost, a city only it visits).
 */
export function fallbackSummaries(cards: PlanCard[]): string[] {
  if (cards.length === 0) return [];
  const only = (card: PlanCard) =>
    cities(card).filter((city) => cards.every((o) => o === card || !o.stops.some((s) => s.city === city)));
  const min = (f: (c: PlanCard) => number) => Math.min(...cards.map(f));
  const max = (f: (c: PlanCard) => number) => Math.max(...cards.map(f));

  return cards.map((card) => {
    const parts: string[] = [];
    const b = bases(card);
    const stay = longest(card);
    if (cards.length > 1 && b === min(bases) && b < max(bases)) {
      parts.push(b === 1 ? `One base, ${plural(stay.nights, "night")} in ${stay.city}` : `Fewest moves: ${b} bases, longest in ${stay.city}`);
    } else if (cards.length > 1 && b === max(bases) && b > min(bases) && cards.filter((c) => bases(c) === b).length === 1) {
      parts.push(`Most ground covered: ${b} bases`);
    } else {
      parts.push(`${b === 1 ? "One base" : `${b} bases`}, ${plural(stay.nights, "night")} in ${stay.city}`);
    }
    const unique = cards.length > 1 ? only(card) : [];
    if (unique.length > 0) parts.push(`the only one with ${unique.slice(0, 2).join(" and ")}`);
    else if (cards.length > 1 && card.travelHours === min((c) => c.travelHours) && card.travelHours < max((c) => c.travelHours)) {
      parts.push("least time travelling");
    } else if (cards.length > 1 && card.estCostUsd === min((c) => c.estCostUsd) && card.estCostUsd < max((c) => c.estCostUsd)) {
      parts.push("lowest estimated cost");
    }
    return parts.join("; ");
  });
}
