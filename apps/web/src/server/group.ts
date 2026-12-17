import { prisma } from "@via/db/client";
import { dbToPrefs } from "@via/db/trip-mapping";
import {
  blendPrefs,
  cleanPersonal,
  dayLeanings,
  netVotes,
  tallyVotes,
  votedOut,
  type DayLeaning,
  type PersonalPrefs,
  type VoteTally,
  type Voice,
} from "@via/core/group";
import type { ItineraryDay } from "@via/core/itinerary/schema";
import type { ExperienceContext, Preferences } from "@via/core/types";
import type { TripPreference } from "@prisma/client";

/**
 * Planning together (phase 5). Callers check the user's role on the trip
 * first (loadTripAs); every member may vote, comment and set their own sliders.
 */

const displayName = (u: { name: string | null; email: string }) => u.name?.trim() || u.email.split("@")[0];

/** Everyone who set their own sliders on the trip. */
export async function loadVoices(tripId: string): Promise<Voice[]> {
  const rows = await prisma.tripMemberPreference.findMany({
    where: { tripId },
    orderBy: { updatedAt: "asc" },
    select: { userId: true, prefs: true, user: { select: { name: true, email: true } } },
  });
  return rows.map((r) => ({
    userId: r.userId,
    name: displayName(r.user),
    prefs: cleanPersonal((r.prefs ?? {}) as Record<string, unknown>),
  }));
}

export interface GroupPlanning {
  /** The trip's sliders with everyone's interests and pace blended in. */
  prefs: Preferences;
  /** Net votes by place name. */
  votes: Map<string, number>;
  /** Places voted down overall: kept out of the plan and out of Claude's catalog. */
  out: Set<string>;
  voices: number;
}

/** What the planner and Claude get for a trip: blended sliders and the votes. */
export async function groupPlanning(tripId: string, preferences: TripPreference | null): Promise<GroupPlanning> {
  const [voices, rows] = await Promise.all([
    loadVoices(tripId),
    prisma.activityVote.findMany({ where: { tripId }, select: { placeName: true, value: true } }),
  ]);
  const votes = netVotes(rows);
  return { prefs: blendPrefs(dbToPrefs(preferences), voices), votes, out: votedOut(votes), voices: voices.length };
}

/** The catalog without places the group voted down. */
export function withoutVotedOut<T extends { name: string }>(experiences: T[], out: Set<string>): T[] {
  return out.size ? experiences.filter((e) => !out.has(e.name)) : experiences;
}

export interface DayComment {
  id: string;
  dayNumber: number;
  userId: string;
  name: string;
  image: string | null;
  body: string;
  createdAt: string;
  mine: boolean;
}

export interface GroupView {
  votes: Record<string, VoteTally>;
  /** Places people can vote on: catalog places in the trip's cities (not notes like "Dinner in Rome"). */
  votable: string[];
  comments: Record<number, DayComment[]>;
  leanings: Record<number, DayLeaning>;
  mySliders: PersonalPrefs | null;
  /** The trip's own sliders, the starting point for a person's sliders. */
  baseSliders: Preferences;
  voices: number;
}

/** Everything the trip page shows about the group, for one user. */
export async function loadGroupView(params: {
  tripId: string;
  userId: string;
  preferences: TripPreference | null;
  days: ItineraryDay[];
  experiences: ExperienceContext[];
}): Promise<GroupView> {
  const { tripId, userId, days, experiences } = params;
  const [voices, voteRows, commentRows] = await Promise.all([
    loadVoices(tripId),
    prisma.activityVote.findMany({ where: { tripId }, select: { placeName: true, userId: true, value: true } }),
    prisma.dayComment.findMany({
      where: { tripId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        dayNumber: true,
        userId: true,
        body: true,
        createdAt: true,
        user: { select: { name: true, email: true, image: true } },
      },
    }),
  ]);
  const base = dbToPrefs(params.preferences);
  const categoryOf = new Map(experiences.map((e) => [e.name, e.category]));
  const slotsOf = (d: ItineraryDay) => [d.morning, d.afternoon, d.evening].map((s) => s.activity);
  // Every catalog place in the trip's cities, so places a day redo brings in can be voted on too.
  const cities = new Set(days.map((d) => d.city));
  const votable = [...new Set(experiences.filter((e) => cities.has(e.city)).map((e) => e.name))];

  const comments: Record<number, DayComment[]> = {};
  for (const c of commentRows) {
    (comments[c.dayNumber] ??= []).push({
      id: c.id,
      dayNumber: c.dayNumber,
      userId: c.userId,
      name: displayName(c.user),
      image: c.user.image,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      mine: c.userId === userId,
    });
  }

  return {
    votes: tallyVotes(voteRows, userId),
    votable,
    comments,
    leanings: dayLeanings(
      days.map((d) => ({
        day_number: d.day_number,
        categories: slotsOf(d).flatMap((n) => (categoryOf.has(n) ? [categoryOf.get(n)!] : [])),
      })),
      voices,
      base,
    ),
    mySliders: voices.find((v) => v.userId === userId)?.prefs ?? null,
    baseSliders: base,
    voices: voices.length,
  };
}

/** Sets, changes or (value 0) clears the user's vote on a place. */
export async function castVote(tripId: string, userId: string, placeName: string, value: -1 | 0 | 1): Promise<void> {
  if (value === 0) {
    await prisma.activityVote.deleteMany({ where: { tripId, userId, placeName } });
    return;
  }
  await prisma.activityVote.upsert({
    where: { tripId_userId_placeName: { tripId, userId, placeName } },
    create: { tripId, userId, placeName, value },
    update: { value },
  });
}

export async function addComment(tripId: string, userId: string, dayNumber: number, body: string) {
  return prisma.dayComment.create({ data: { tripId, userId, dayNumber, body }, select: { id: true, createdAt: true } });
}

/** The author or the trip's owner may delete a comment. */
export async function deleteComment(tripId: string, commentId: string, userId: string, isOwner: boolean): Promise<boolean> {
  const { count } = await prisma.dayComment.deleteMany({
    where: { id: commentId, tripId, ...(isOwner ? {} : { userId }) },
  });
  return count > 0;
}

/** Saves the user's own sliders (null clears them, so they stop counting). */
export async function saveMySliders(tripId: string, userId: string, prefs: PersonalPrefs | null): Promise<void> {
  if (!prefs) {
    await prisma.tripMemberPreference.deleteMany({ where: { tripId, userId } });
    return;
  }
  await prisma.tripMemberPreference.upsert({
    where: { tripId_userId: { tripId, userId } },
    create: { tripId, userId, prefs },
    update: { prefs },
  });
}
