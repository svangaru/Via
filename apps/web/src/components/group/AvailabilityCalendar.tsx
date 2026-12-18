"use client";

import { useMemo, useRef } from "react";
import { addDays } from "@via/core/dates";
import type { DateRange } from "@via/core/group-trip";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
// Literal classes so Tailwind keeps them: more people free, stronger emerald.
const HEAT = ["bg-white", "bg-emerald/10", "bg-emerald/25", "bg-emerald/45", "bg-emerald/70", "bg-emerald text-white"];

interface Month {
  key: string;
  label: string;
  /** Leading blanks before the 1st (Monday first). */
  offset: number;
  days: string[];
}

function monthsIn(window: DateRange): Month[] {
  const out: Month[] = [];
  let cursor = `${window.start.slice(0, 7)}-01`;
  while (cursor <= window.end) {
    const first = new Date(`${cursor}T12:00:00Z`);
    const label = first.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
    const days: string[] = [];
    for (let d = cursor; d.slice(0, 7) === cursor.slice(0, 7); d = addDays(d, 1)) days.push(d);
    out.push({ key: cursor, label, offset: (first.getUTCDay() + 6) % 7, days });
    cursor = addDays(days[days.length - 1], 1);
  }
  return out;
}

/**
 * A month grid over the group's window. "mine" toggles the person's own free
 * days (shift-click fills a range); "heat" shades each day by how many
 * people are free, with their names on hover.
 */
export function AvailabilityCalendar({
  window,
  mode,
  selected,
  onToggle,
  heat,
  highlight,
  disabled = false,
}: {
  window: DateRange;
  mode: "mine" | "heat";
  selected?: Set<string>;
  onToggle?: (days: string[], on: boolean) => void;
  heat?: Map<string, { free: number; names: string[] }>;
  /** A date range to outline (the option being looked at, or the picked dates). */
  highlight?: DateRange | null;
  disabled?: boolean;
}) {
  const months = useMemo(() => monthsIn(window), [window]);
  const last = useRef<string | null>(null);
  const max = useMemo(() => Math.max(1, ...[...(heat?.values() ?? [])].map((h) => h.free)), [heat]);

  const click = (date: string, shift: boolean) => {
    if (!onToggle || disabled) return;
    const on = !selected?.has(date);
    if (shift && last.current) {
      const [a, b] = last.current < date ? [last.current, date] : [date, last.current];
      const range: string[] = [];
      for (let d = a; d <= b; d = addDays(d, 1)) if (d >= window.start && d <= window.end) range.push(d);
      onToggle(range, on);
    } else onToggle([date], on);
    last.current = date;
  };

  return (
    <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
      {months.map((m) => (
        <div key={m.key}>
          <p className="mb-3 text-[15px] font-medium">{m.label}</p>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((w) => (
              <span key={w} className="pb-1 font-mono text-[11px] text-graphite-500">
                {w}
              </span>
            ))}
            {Array.from({ length: m.offset }, (_, i) => (
              <span key={`b${i}`} />
            ))}
            {m.days.map((date) => {
              const inWindow = date >= window.start && date <= window.end;
              const day = Number(date.slice(8));
              const outlined = highlight && date >= highlight.start && date <= highlight.end;
              if (!inWindow) {
                return (
                  <span key={date} className="flex h-9 items-center justify-center text-[13px] text-graphite-200">
                    {day}
                  </span>
                );
              }
              if (mode === "heat") {
                const h = heat?.get(date);
                const level = h?.free ? Math.max(1, Math.round((h.free / max) * (HEAT.length - 1))) : 0;
                return (
                  <span
                    key={date}
                    title={h?.free ? `${h.free} free: ${h.names.join(", ")}` : "Nobody free yet"}
                    className={`flex h-9 items-center justify-center rounded text-[13px] tabular-nums ${HEAT[level]} ${outlined ? "ring-2 ring-ink" : "border border-line"}`}
                  >
                    {day}
                  </span>
                );
              }
              const on = selected?.has(date) ?? false;
              return (
                <button
                  type="button"
                  key={date}
                  disabled={disabled}
                  onClick={(e) => click(date, e.shiftKey)}
                  aria-pressed={on}
                  aria-label={`${date}${on ? ", free" : ""}`}
                  className={`h-9 rounded text-[13px] tabular-nums transition-colors disabled:cursor-default ${
                    on ? "bg-emerald text-white" : "border border-line hover:border-ink"
                  } ${outlined ? "ring-2 ring-ink" : ""}`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
