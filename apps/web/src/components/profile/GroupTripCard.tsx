import { DeleteGroupTrip } from "@/components/group/DeleteGroupTrip";

/** A group trip still being decided, on the profile: open it, or delete it (organizer) / leave it. */
export function GroupTripCard({
  id,
  name,
  detail,
  organizer,
}: {
  id: string;
  name: string;
  detail: string;
  /** null when you're the organizer. */
  organizer: string | null;
}) {
  return (
    <article className="flex h-full flex-col rounded border border-line p-5 transition-colors hover:border-ink">
      <a href={`/group/${id}`} className="block flex-1">
        <p className="text-[17px] font-medium">{name}</p>
        <p className="mt-1 text-sm text-graphite-600">{detail}</p>
        <p className="mt-3 text-sm text-graphite-500">{organizer === null ? "You're organizing" : `Organized by ${organizer}`}</p>
      </a>
      <div className="mt-4 border-t border-line pt-3">
        <DeleteGroupTrip tripId={id} owner={organizer === null} compact />
      </div>
    </article>
  );
}
