import { formatDate } from "@via/core/dates";
import { bookByLabel, type BookByReminder } from "@via/core/itinerary/booking";

/**
 * Places to book soon (book-by date within 14 days), shown to everyone on the
 * trip on the trip page and the group page. In-app only (phase 5, Dec 18, 2026).
 */
export function BookByReminders({ items, className = "" }: { items: BookByReminder[]; className?: string }) {
  if (!items.length) return null;
  return (
    <section aria-label="Book soon" className={`border-b border-line bg-sand ${className}`}>
      <div className="mx-auto max-w-[1280px] px-6 py-4 md:px-10">
        <p className="via-label mb-2">Book soon</p>
        <ul className="space-y-1.5 text-[15px]">
          {items.map((b) => (
            <li key={`${b.dayNumber}-${b.name}`} className="flex flex-wrap items-baseline gap-x-3">
              <span className={b.daysLeft <= 2 ? "font-medium" : ""}>{bookByLabel(b.daysLeft)}</span>
              <span>
                {b.url ? (
                  <a href={b.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                    {b.name} ↗
                  </a>
                ) : (
                  b.name
                )}
              </span>
              <span className="text-graphite-600">
                Day {b.dayNumber} · book by {formatDate(b.bookBy)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
