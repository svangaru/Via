/**
 * Calendar export (.ics, RFC 5545) for Apple Calendar and Google Calendar.
 * One all-day event per trip day, so nothing depends on time zones: the date
 * is the destination's date, and the day's plan goes in the description.
 */

import type { ItineraryDay } from "./itinerary/schema";

/** Escapes TEXT values (backslash, semicolon, comma, newline). */
export function icsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Folds a content line at 75 octets, continuing with a space (multi-byte safe). */
export function foldLine(line: string): string {
  const bytes = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = bytes.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (size + n > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const compactDate = (iso: string) => iso.replace(/-/g, "");

function nextDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function buildIcs(params: {
  tripId: string;
  title: string;
  days: ItineraryDay[];
  /** Link back to the trip, added to every event. */
  url?: string;
  now?: Date;
}): string {
  const stamp = (params.now ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Via//Trip planner//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(params.title)}`,
  ];
  for (const day of params.days) {
    const slots = (["morning", "afternoon", "evening"] as const)
      .map((s) => `${s[0].toUpperCase()}${s.slice(1)}: ${day[s].activity}`)
      .join("\n");
    const travel = day.transport_from_previous
      ? `\nTravel: ${day.transport_from_previous.mode}, ${day.transport_from_previous.duration}`
      : "";
    const stay = day.accommodation.type !== "none" ? `\nStay: ${day.accommodation.type}, ${day.accommodation.area}` : "";
    const summary = `Day ${day.day_number} · ${day.city}${day.day_theme ? `: ${day.day_theme}` : ""}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${params.tripId}-day-${day.day_number}@via-planner`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compactDate(day.date)}`,
      `DTEND;VALUE=DATE:${compactDate(nextDate(day.date))}`,
      `SUMMARY:${icsText(summary)}`,
      `LOCATION:${icsText(`${day.city}, ${day.country}`)}`,
      `DESCRIPTION:${icsText(`${slots}${travel}${stay}${params.url ? `\n\n${params.url}` : ""}`)}`,
      ...(params.url ? [`URL:${params.url}`] : []),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
