"use client";

import { useState } from "react";
import type { VoteTally, DayLeaning } from "@via/core/group";
import type { DayComment } from "@/server/group";

/** What a day card needs to show the group's votes, comments and leaning. */
export interface DayTalk {
  votes: Record<string, VoteTally>;
  votable: Set<string>;
  onVote: (placeName: string, value: -1 | 0 | 1) => void;
  leaning: DayLeaning | null;
  comments: DayComment[];
  onComment: (body: string) => Promise<boolean>;
  onDeleteComment: (id: string) => void;
  /** The owner may delete anyone's comment. */
  canDeleteAll: boolean;
}

function Thumb({ down = false }: { down?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={`h-3.5 w-3.5 ${down ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
      <path d="M5 7.5V14H2.5V7.5H5zM5 7.5l2.6-5c1.2 0 1.9.8 1.6 2L8.7 6.5h4c.9 0 1.5.8 1.3 1.6l-1.1 4.6c-.2.8-.8 1.3-1.6 1.3H5" />
    </svg>
  );
}

/** Thumbs up and down on one place, with the group's counts. */
export function VoteButtons({ name, tally, onVote }: { name: string; tally?: VoteTally; onVote: DayTalk["onVote"] }) {
  const t = tally ?? { up: 0, down: 0, mine: 0 };
  const button = (value: 1 | -1) => {
    const on = t.mine === value;
    const count = value === 1 ? t.up : t.down;
    return (
      <button
        onClick={() => onVote(name, on ? 0 : value)}
        aria-pressed={on}
        aria-label={`${value === 1 ? "Thumbs up" : "Thumbs down"} for ${name}${count ? ` (${count})` : ""}`}
        className={`inline-flex h-8 items-center gap-1.5 rounded border px-2.5 font-mono text-[12px] tabular-nums transition-colors ${
          on
            ? value === 1
              ? "border-emerald bg-emerald text-white"
              : "border-ink bg-ink text-white"
            : "border-graphite-200 text-graphite-600 hover:border-ink hover:text-ink"
        }`}
      >
        <Thumb down={value === -1} />
        {count > 0 && count}
      </button>
    );
  };
  return (
    <div className="flex gap-1.5">
      {button(1)}
      {button(-1)}
    </div>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** The day's comment thread and a box to add one. */
export function DayComments({ dayNumber, talk }: { dayNumber: number; talk: DayTalk }) {
  const [open, setOpen] = useState(talk.comments.length > 0);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    if (await talk.onComment(body)) setDraft("");
    setSending(false);
  };

  if (!open) {
    return (
      <div className="border-t border-line px-6 py-3 md:px-8">
        <button onClick={() => setOpen(true)} className="text-sm text-graphite-500 underline-offset-4 hover:text-ink hover:underline">
          Add a comment
        </button>
      </div>
    );
  }

  return (
    <div className="border-t border-line px-6 py-5 md:px-8">
      <p className="via-label mb-3">Comments</p>
      {talk.comments.length > 0 && (
        <ul className="mb-4 space-y-3">
          {talk.comments.map((c) => (
            <li key={c.id} className="flex gap-3">
              {c.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.image} alt="" className="mt-0.5 h-7 w-7 shrink-0 rounded-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-linen text-[12px] font-medium" aria-hidden>
                  {c.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-medium">{c.mine ? "You" : c.name}</span>
                  <span className="ml-2 font-mono text-[12px] text-graphite-500">{when(c.createdAt)}</span>
                  {(c.mine || talk.canDeleteAll) && (
                    <button
                      onClick={() => talk.onDeleteComment(c.id)}
                      className="ml-3 text-[12px] text-graphite-500 hover:text-ink"
                      aria-label={`Delete comment from ${c.mine ? "you" : c.name}`}
                    >
                      Delete
                    </button>
                  )}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-[1.45] text-ink">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor={`comment-${dayNumber}`} className="sr-only">
          Comment on day {dayNumber}
        </label>
        <textarea
          id={`comment-${dayNumber}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
          }}
          maxLength={2000}
          rows={1}
          placeholder="Ideas, questions, who's in…"
          className="via-field min-h-[40px] flex-1 resize-y"
        />
        <button
          onClick={() => void send()}
          disabled={sending || !draft.trim()}
          className="h-10 shrink-0 rounded bg-ink px-4 text-[15px] text-white transition-opacity disabled:opacity-40"
        >
          {sending ? "Posting…" : "Post"}
        </button>
      </div>
    </div>
  );
}
