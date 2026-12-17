/**
 * One line per route card saying what sets it apart from the others
 * ("Just two cities, so five slow nights in Rome and only one train").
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
      `Cities slept in: ${bases(c)}; moves: ${c.moves}; travel between cities: ${Math.round(c.travelHours * 10) / 10} h; planned places: ${c.places}; est. cost per person: $${c.estCostUsd}`,
    ].join("\n");
  });
  return [
    `Here are ${cards.length} routes for the same trip of ${plural(cards[0]?.totalDays ?? 0, "day")} (${plural(Math.max(0, (cards[0]?.totalDays ?? 1) - 1), "night")}). Count nights from the stops, never days.`,
    "",
    blocks.join("\n\n"),
    "",
    `For each route write one line of at most 16 words (under 110 characters, or it gets cut off) that tells a friend what sets it apart from the other${cards.length > 2 ? "s" : ""}. Pick from pace, how many cities you sleep in, a city only it includes or lingers in, travel time or cost.`,
    "Make it conversational and a little quippy, like a well-travelled friend talking you through the options. A wry aside or a playful turn of phrase is welcome, but the difference must be clear and every fact (cities, nights, hours, places) must come from the list above. Never invent places, events or prices, and use the city and move counts exactly as given. Say cities, never bases.",
    'Each line sits on its own shuffled card, so don\'t number or name the route ("Route 2", "This route") and lead with the point. Two examples of the tone from a different trip, not to be reused word for word. "Six nights in Kyoto and nowhere else, so your suitcase gets a holiday too." "Swaps two Lisbon days for Porto\'s port cellars, and the 3 h train is the price of admission."',
    'No colons and no semicolons anywhere in a line. Use commas, "and" or "so" instead.',
    'No emoji, no exclamation marks, no stock travel words like "perfect", "ideal", "unforgettable", "hidden gem" or "bucket list".',
    `Reply with only a JSON object mapping each route number to its line, like {"1": "...", "2": "..."}, with all ${cards.length} routes.`,
  ].join("\n");
}

/**
 * Lines from Claude's reply in card order, or null when it isn't one line per
 * card. The reply maps route numbers to lines ({"1": "...", ...}) so a line
 * can't land on the wrong card; a plain array is accepted too.
 */
export function parseSummaries(text: string, count: number): string[] | null {
  const clean = text.replace(/```json|```/g, "").trim();
  const objStart = clean.indexOf("{");
  const arrStart = clean.indexOf("[");
  const isObject = objStart !== -1 && (arrStart === -1 || objStart < arrStart);
  const start = isObject ? objStart : arrStart;
  const end = clean.lastIndexOf(isObject ? "}" : "]");
  if (start === -1 || end <= start) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(clean.slice(start, end + 1));
  } catch {
    return null;
  }
  let parsed: unknown[];
  if (Array.isArray(raw)) parsed = raw;
  else if (raw && typeof raw === "object") {
    const byKey = raw as Record<string, unknown>;
    parsed = Array.from({ length: count }, (_, i) => byKey[String(i + 1)]);
  } else return null;
  if (parsed.length !== count) return null;
  const lines = parsed.map((l) =>
    typeof l === "string"
      ? l
          .replace(/\s+/g, " ")
          .trim()
          // Cards are shuffled and unnumbered: drop "Route 2:" / "Route 2 is" openers.
          .replace(/^(?:this route|route \d+)\s*(?:[:,–—-]\s*|is\s+)?/i, "")
          // No colons or semicolons on the cards.
          .replace(/\s*[:;]\s*/g, ", ")
          .replace(/^./, (c) => c.toUpperCase())
      : "",
  );
  if (lines.some((l) => l.length === 0)) return null;
  return lines.map((l) => (l.length > SUMMARY_MAX_CHARS ? `${l.slice(0, SUMMARY_MAX_CHARS - 1).trimEnd()}…` : l));
}

/**
 * Lines from the facts alone: what each card has most or least of compared
 * with the others (cities, travel, cost, a city only it visits).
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
      parts.push(b === 1 ? `${plural(stay.nights, "night")} in ${stay.city} and nowhere else` : `Fewest moves with ${b} cities, longest in ${stay.city}`);
    } else if (cards.length > 1 && b === max(bases) && b > min(bases) && cards.filter((c) => bases(c) === b).length === 1) {
      parts.push(`Most ground covered with ${b} cities`);
    } else {
      parts.push(b === 1 ? `${plural(stay.nights, "night")} in ${stay.city} and nowhere else` : `${b} cities, ${plural(stay.nights, "night")} in ${stay.city}`);
    }
    const unique = cards.length > 1 ? only(card) : [];
    if (unique.length > 0) parts.push(`the only one with ${unique.slice(0, 2).join(" and ")}`);
    else if (cards.length > 1 && card.travelHours === min((c) => c.travelHours) && card.travelHours < max((c) => c.travelHours)) {
      parts.push("least time travelling");
    } else if (cards.length > 1 && card.estCostUsd === min((c) => c.estCostUsd) && card.estCostUsd < max((c) => c.estCostUsd)) {
      parts.push("lowest estimated cost");
    }
    return parts.join(", ");
  });
}
