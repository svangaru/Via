"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSession, signIn } from "@/lib/auth-client";
import {
  SLIDER_GROUPS,
  DEFAULT_PREFS,
  GROUP_TYPES,
  DIETARY_OPTIONS,
  countryFlavor,
  defaultCity,
} from "@via/core/constants";
import { CityField } from "@/components/wizard/CityField";
import { formatDate, daysBetween, addDays, todayIso } from "@via/core/dates";
import { AIRPORT_CODE } from "@via/core/api/schemas";
import { airportsFor, findAirport } from "@via/core/airports";
import type { Preferences, TripInput } from "@via/core/types";
import { streamPost } from "@/lib/sse-client";
import {
  loadWizardState,
  saveWizardState,
  setResumeGeneration,
  consumeResumeGeneration,
  clearWizardState,
} from "@/lib/wizard-storage";
import { PrefSlider } from "@/components/wizard/PrefSlider";
import { GeneratingScreen } from "@/components/wizard/GeneratingScreen";
import { PlanChooser, type ShownOption } from "@/components/wizard/PlanChooser";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";

const STEPS = [
  "Dates & Flights",
  "Travelers",
  "Experiences",
  "Style & Stays",
  "Budget",
  "Review",
];
const PARTS_OF_DAY: TripInput["arrivalTime"][] = [
  "Morning",
  "Afternoon",
  "Evening",
  "Late night",
];
const STEP_BLURBS = [
  "When do you arrive, and which airports?",
  "Who's coming?",
  "What do you want to do most? Slide what matters.",
  "Your pace, discovery style, and where you sleep.",
  "What's the daily damage you're comfortable with?",
  "One last look before we generate.",
];

const FIELD = "via-field";

/** "a, b and c" */
function listJoin(items: string[]): string {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
const LABEL = "mb-2 block text-sm font-medium text-ink";

type GenEvent =
  | { type: "phase"; message: string; progress: number }
  | { type: "done"; itineraryId: string }
  | { type: "error"; message: string };

export function Wizard({
  initialCountries,
  initialTripId = null,
}: {
  initialCountries: string[];
  /** Reopen a saved trip (a draft or a duplicate) instead of starting fresh. */
  initialTripId?: string | null;
}) {
  const router = useRouter();
  const { status } = useSession();
  const { show, toast } = useToast();

  const [step, setStep] = useState(0);
  const [tripId, setTripId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(0);
  const [genPhase, setGenPhase] = useState("");
  // Phase 4.5: the routes shown for this trip, and sets turned down this session.
  const [choice, setChoice] = useState<{ tripId: string; requestId: string; options: ShownOption[] } | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  // Gates persistence + resume on client-side rehydration to avoid an SSR
  // hydration mismatch (server has no sessionStorage).
  const [hydrated, setHydrated] = useState(false);
  const [resumePending, setResumePending] = useState(false);

  // "Today" is the traveler's local date. The server's guess is replaced on
  // mount so the field never starts on yesterday (or tomorrow) near midnight.
  const [today, setToday] = useState(() => todayIso());
  const [trip, setTrip] = useState<TripInput>({
    startDate: todayIso(),
    endDate: addDays(todayIso(), 7),
    startCity: defaultCity(initialCountries[0] ?? "IT") || "Rome",
    endCity: "",
    returnTrip: true,
    groupSize: 2,
    groupType: "Friends",
    dietary: [],
    mobility: false,
    budget: 150,
    countries: initialCountries.length ? initialCountries.slice(0, 1) : ["IT"],
    originAirport: "",
    arrivalAirport: "",
    flightCode: "",
    arrivalTime: "Morning",
    departureTime: "Morning",
  });
  const [prefs, setPrefs] = useState<Preferences>({ ...DEFAULT_PREFS });

  // After mount, rehydrate any saved wizard state and resume intent.
  useEffect(() => {
    const now = todayIso();
    setToday(now);
    const savedState = loadWizardState();
    // A saved draft whose start date has passed keeps its length but starts today.
    const freshDates = (t: TripInput): TripInput => {
      if (t.startDate >= now) return t;
      const length = Math.max(1, daysBetween(t.startDate, t.endDate) - 1);
      return { ...t, startDate: now, endDate: addDays(now, length) };
    };
    if (consumeResumeGeneration()) setResumePending(true);
    if (initialTripId) {
      // A saved trip wins over the tab's draft: load it from the server.
      fetch(`/api/trips/${initialTripId}`)
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("not found"))))
        .then((data: { tripId: string; trip: TripInput; prefs: Preferences }) => {
          setTripId(data.tripId);
          setTrip(freshDates(data.trip));
          setPrefs(data.prefs);
          setStep(0);
        })
        .catch(() => show("Could not open that trip. Starting a new one"))
        .finally(() => setHydrated(true));
      return;
    }
    // Restore the tab's draft only for the country that was picked: choosing
    // Türkiye on the globe must not reopen an unfinished Brazil trip.
    const picked = initialCountries[0]?.toUpperCase();
    if (savedState && (!picked || savedState.trip.countries[0]?.toUpperCase() === picked)) {
      setTrip(freshDates(savedState.trip));
      setPrefs(savedState.prefs);
      setStep(savedState.step);
    } else setTrip((t) => ({ ...t, startDate: now, endDate: addDays(now, 7) }));
    setHydrated(true);
    // Runs once on mount; initialTripId comes from the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Drop an arriving airport that isn't in the trip's countries (old drafts, typed codes).
  useEffect(() => {
    if (!hydrated || !trip.arrivalAirport) return;
    const inTrip = airportsFor(trip.countries).some((g) =>
      g.airports.some((ap) => ap.code === trip.arrivalAirport),
    );
    if (!inTrip) setTrip((t) => ({ ...t, arrivalAirport: "" }));
  }, [hydrated, trip.arrivalAirport, trip.countries]);

  // Keep sessionStorage in sync (only after rehydration, so we never clobber it).
  useEffect(() => {
    if (hydrated) saveWizardState({ trip, prefs, step });
  }, [hydrated, trip, prefs, step]);

  const primaryCode = trip.countries[0] ?? "IT";
  const flavor = countryFlavor(primaryCode);
  const totalDays = daysBetween(trip.startDate, trip.endDate);
  const originOk = AIRPORT_CODE.test(trip.originAirport);
  const arrivalGroups = airportsFor(trip.countries);
  const arrivalOk = arrivalGroups.some((g) =>
    g.airports.some((ap) => ap.code === trip.arrivalAirport),
  );
  // What still blocks step 1, in plain words, shown next to Continue.
  const step0Missing = [
    trip.startDate < today && "a start date from today on",
    (totalDays < 3 || totalDays > 365) &&
      "an end date 2 to 364 days after the start",
    !trip.startCity.trim() && "a start city",
    !originOk && "your departing airport",
    !arrivalOk && "your arriving airport",
  ].filter((m): m is string => Boolean(m));
  const stepValid = [
    step0Missing.length === 0,
    trip.groupSize >= 1,
    true, // Experiences sliders
    true, // Style & Stays sliders
    trip.budget >= 20,
    true, // Review
  ][step];

  /** Persists the draft (POST first time, PATCH after). Returns the trip id. */
  const persistDraft = useCallback(async (): Promise<string | null> => {
    if (status !== "authenticated") return tripId;
    try {
      const url = tripId ? `/api/trips/${tripId}` : "/api/trips";
      const res = await fetch(url, {
        method: tripId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trip, prefs }),
      });
      if (!res.ok) return tripId;
      const data = await res.json();
      if (data.tripId && data.tripId !== tripId) setTripId(data.tripId);
      return data.tripId ?? tripId;
    } catch {
      return tripId;
    }
  }, [status, tripId, trip, prefs]);

  const next = async () => {
    await persistDraft();
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const runGeneration = useCallback(
    async (id: string, optionId?: string) => {
      setGenerating(true);
      setGenProgress(0.05);
      setGenPhase("Starting…");
      try {
        await streamPost<GenEvent>(
          "/api/generate",
          { tripId: id, engine: "live", ...(optionId ? { optionId } : {}) },
          (ev) => {
            if (ev.type === "phase") {
              setGenProgress(ev.progress);
              setGenPhase(ev.message);
            } else if (ev.type === "done") {
              clearWizardState();
              router.push(`/trip/${id}`);
            } else if (ev.type === "error") {
              throw new Error(ev.message);
            }
          },
        );
      } catch (err) {
        setGenerating(false);
        show(err instanceof Error ? err.message : "Generation failed");
      }
    },
    [router, show],
  );

  /**
   * Asks the planner for up to three routes (free, no Claude). One route goes
   * straight to writing; more are shown to pick from. `dismiss` holds the sets
   * already turned down, so "None of these" never shows them again.
   */
  const loadOptions = useCallback(
    async (dismiss: string[] = []) => {
      const id = choice?.tripId ?? (await persistDraft());
      if (!id) {
        show("Could not save trip — please retry");
        return;
      }
      setLoadingOptions(true);
      try {
        const res = await fetch(`/api/trips/${id}/options`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dismiss }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Could not plan routes");
        const options = data.options as ShownOption[];
        setDismissed(dismiss);
        if (data.group) {
          // Group trips (phase 5.6): everyone votes on the routes on the group page.
          clearWizardState();
          router.push(`/group/${id}`);
          return;
        }
        if (options.length === 1) {
          setChoice(null);
          await runGeneration(id, options[0].id);
        } else {
          setChoice({ tripId: id, requestId: data.requestId, options });
          window.scrollTo({ top: 0 });
        }
      } catch (err) {
        show(err instanceof Error ? err.message : "Could not plan routes");
      } finally {
        setLoadingOptions(false);
      }
    },
    [choice, persistDraft, runGeneration, show, router],
  );

  // Resume generation after a sign-in round-trip, once state is rehydrated and
  // the session is authenticated. runGeneration is in deps, so it re-fires with
  // the rehydrated trip/prefs rather than the defaults.
  useEffect(() => {
    if (hydrated && resumePending && status === "authenticated") {
      setResumePending(false);
      void loadOptions();
    }
  }, [hydrated, resumePending, status, loadOptions]);

  const onGenerate = () => {
    if (status !== "authenticated") {
      // Persist intent + state, then return to this exact wizard after auth.
      setResumeGeneration();
      saveWizardState({ trip, prefs, step });
      const callbackUrl = `/plan?countries=${trip.countries.join(",")}`;
      void signIn({ callbackUrl });
      return;
    }
    setChoice(null);
    void loadOptions();
  };

  if (generating) {
    return (
      <GeneratingScreen
        progress={genProgress}
        phase={genPhase}
        countryName={flavor.name}
      />
    );
  }

  if (choice) {
    return (
      <>
        <PlanChooser
          countryName={flavor.name}
          options={choice.options}
          busy={loadingOptions}
          onPick={(optionId) => void runGeneration(choice.tripId, optionId)}
          onNoneOfThese={() => void loadOptions([...dismissed, choice.requestId])}
          onBack={() => {
            setChoice(null);
            setDismissed([]);
          }}
        />
        {toast}
      </>
    );
  }

  const chip = (on: boolean) =>
    `inline-flex h-11 items-center rounded border px-4 text-[15px] transition-colors duration-200 ease-via ${
      on
        ? "border-ink bg-ink text-white"
        : "border-graphite-200 bg-white text-ink hover:border-ink"
    }`;

  return (
    <div className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader
          cta={false}
          className="mx-auto max-w-[1280px] px-6 py-6 md:px-10"
        />
      </div>

      <div className="mx-auto grid max-w-[1280px] gap-10 px-6 py-12 md:px-10 lg:grid-cols-12 lg:py-16">
        <aside className="lg:col-span-3">
          <button
            onClick={() => router.push("/globe")}
            className="mb-8 text-[15px] text-graphite-500 transition-colors hover:text-ink"
          >
            ← Back to globe
          </button>
          <p className="via-label mb-4">{flavor.name}</p>
          <ol className="flex gap-2 overflow-x-auto lg:flex-col lg:gap-0">
            {STEPS.map((label, i) => {
              const active = i === step;
              const done = i < step;
              return (
                <li key={label} className="shrink-0">
                  <button
                    onClick={() => i < step && setStep(i)}
                    disabled={i > step}
                    aria-current={active ? "step" : undefined}
                    className={`flex w-full items-baseline gap-4 border-t py-3 text-left transition-colors lg:py-4 ${
                      active
                        ? "border-ink text-ink"
                        : "border-line text-graphite-500"
                    } ${done ? "hover:text-ink" : ""} disabled:cursor-default`}
                  >
                    <span
                      className={`font-mono text-[12px] ${active ? "text-emerald" : ""}`}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="whitespace-nowrap text-[15px]">
                      {label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>

        <main className="lg:col-span-8 lg:col-start-5">
          <p className="via-label mb-4">
            Step {step + 1} of {STEPS.length}
          </p>
          <h1 className="text-[clamp(36px,4.5vw,56px)] font-light leading-none tracking-tightest">
            {STEPS[step]}
          </h1>
          <p className="mb-10 mt-4 text-[17px] text-graphite-500">
            {STEP_BLURBS[step]}
          </p>

          {step === 0 && (
            <div className="space-y-8">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="start-date" className={LABEL}>
                    Start date
                  </label>
                  <input
                    id="start-date"
                    type="date"
                    className={FIELD}
                    required
                    min={today}
                    value={trip.startDate}
                    onChange={(e) => {
                      const startDate = e.target.value;
                      // Keep the trip length when the start moves past the end.
                      const endDate =
                        startDate && startDate >= trip.endDate
                          ? addDays(startDate, Math.max(2, totalDays - 1))
                          : trip.endDate;
                      setTrip({ ...trip, startDate, endDate });
                    }}
                  />
                </div>
                <div>
                  <label htmlFor="end-date" className={LABEL}>
                    End date
                  </label>
                  <input
                    id="end-date"
                    type="date"
                    className={FIELD}
                    required
                    min={trip.startDate ? addDays(trip.startDate, 2) : today}
                    value={trip.endDate}
                    onChange={(e) =>
                      setTrip({ ...trip, endDate: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <CityField
                  label="Start city"
                  countryCode={primaryCode}
                  value={trip.startCity}
                  onChange={(city) => setTrip({ ...trip, startCity: city })}
                />
                <CityField
                  label="End city"
                  countryCode={primaryCode}
                  disabled={trip.returnTrip}
                  value={trip.returnTrip ? trip.startCity : trip.endCity}
                  onChange={(city) => setTrip({ ...trip, endCity: city })}
                />
              </div>
              <label className="flex cursor-pointer items-center gap-3 text-[15px]">
                <input
                  type="checkbox"
                  checked={trip.returnTrip}
                  onChange={(e) =>
                    setTrip({ ...trip, returnTrip: e.target.checked })
                  }
                  className="h-[18px] w-[18px] accent-emerald"
                />
                Return trip (end where I start)
              </label>

              <div className="border-t border-line pt-8">
                <p className="via-label mb-5">Flights</p>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="origin" className={LABEL}>
                      Departing airport{" "}
                      <span className="text-graphite-500">(required)</span>
                    </label>
                    <input
                      id="origin"
                      className={FIELD}
                      placeholder="e.g. JFK"
                      required
                      autoComplete="off"
                      spellCheck={false}
                      aria-invalid={
                        trip.originAirport.length === 3 && !originOk
                      }
                      aria-describedby="origin-hint"
                      value={trip.originAirport}
                      maxLength={3}
                      onChange={(e) =>
                        setTrip({
                          ...trip,
                          originAirport: e.target.value
                            .toUpperCase()
                            .replace(/[^A-Z]/g, ""),
                        })
                      }
                    />
                    <p
                      id="origin-hint"
                      className="mt-1.5 text-xs text-graphite-500"
                    >
                      3-letter airport code
                    </p>
                  </div>
                  <div>
                    <label htmlFor="arrival" className={LABEL}>
                      Arriving airport{" "}
                      <span className="text-graphite-500">(required)</span>
                    </label>
                    <select
                      id="arrival"
                      className={FIELD}
                      required
                      value={trip.arrivalAirport}
                      onChange={(e) => {
                        const code = e.target.value;
                        const airport = findAirport(code);
                        // Start where you land, when that city is in the first country.
                        const startCity =
                          airport && airport.country === primaryCode
                            ? airport.city
                            : trip.startCity;
                        setTrip({ ...trip, arrivalAirport: code, startCity });
                      }}
                    >
                      <option value="" disabled>
                        Choose an airport
                      </option>
                      {arrivalGroups.map((g) => (
                        <optgroup
                          key={g.country}
                          label={countryFlavor(g.country).name}
                        >
                          {g.airports.map((ap) => (
                            <option key={ap.code} value={ap.code}>
                              {ap.code} · {ap.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="mt-5 grid gap-5 sm:grid-cols-3">
                  <div>
                    <label htmlFor="arrive-time" className={LABEL}>
                      Arrive
                    </label>
                    <select
                      id="arrive-time"
                      className={FIELD}
                      value={trip.arrivalTime}
                      onChange={(e) =>
                        setTrip({
                          ...trip,
                          arrivalTime: e.target
                            .value as TripInput["arrivalTime"],
                        })
                      }
                    >
                      {PARTS_OF_DAY.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="depart-time" className={LABEL}>
                      Depart
                    </label>
                    <select
                      id="depart-time"
                      className={FIELD}
                      value={trip.departureTime}
                      onChange={(e) =>
                        setTrip({
                          ...trip,
                          departureTime: e.target
                            .value as TripInput["departureTime"],
                        })
                      }
                    >
                      {PARTS_OF_DAY.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="flight-code" className={LABEL}>
                      Flight code
                    </label>
                    <input
                      id="flight-code"
                      className={FIELD}
                      placeholder="Optional"
                      value={trip.flightCode}
                      maxLength={16}
                      onChange={(e) =>
                        setTrip({
                          ...trip,
                          flightCode: e.target.value.toUpperCase(),
                        })
                      }
                    />
                  </div>
                </div>
                <p className="mt-3 text-sm text-graphite-500">
                  A late arrival keeps Day 1 light so you don&apos;t waste it.
                </p>
              </div>

              <div className="flex items-baseline justify-between gap-4 rounded bg-linen px-5 py-4">
                <span className="text-[15px]">
                  {totalDays >= 3
                    ? `${formatDate(trip.startDate)} → ${formatDate(trip.endDate)}`
                    : "Trips need at least 3 days"}
                </span>
                {totalDays >= 3 && (
                  <span className="font-mono text-[13px] text-emerald">
                    {totalDays} days
                  </span>
                )}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-10">
              <div>
                <div className="mb-4 flex items-baseline justify-between">
                  <label htmlFor="group-size" className="text-base font-medium">
                    Travelers
                  </label>
                  <span className="font-mono text-sm">{trip.groupSize}</span>
                </div>
                <input
                  id="group-size"
                  type="range"
                  min={1}
                  max={12}
                  value={trip.groupSize}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setTrip((t) => ({
                      ...t,
                      groupSize: n,
                      // Moving off 1 leaves "Solo"; landing on 1 means Solo.
                      groupType:
                        n === 1
                          ? "Solo"
                          : t.groupType === "Solo"
                            ? "Friends"
                            : t.groupType,
                    }));
                  }}
                  className="via-slider"
                  style={{
                    ["--p" as string]: `${((trip.groupSize - 1) / 11) * 100}%`,
                  }}
                />
              </div>
              <fieldset>
                <legend className={LABEL}>Group type</legend>
                <div className="flex flex-wrap gap-2">
                  {GROUP_TYPES.map((g) => (
                    <button
                      key={g}
                      aria-pressed={trip.groupType === g}
                      onClick={() =>
                        setTrip((t) => ({
                          ...t,
                          groupType: g,
                          // Sync the count to the chosen group type.
                          groupSize:
                            g === "Solo"
                              ? 1
                              : g === "Couple"
                                ? 2
                                : t.groupSize < 2
                                  ? 3
                                  : t.groupSize,
                        }))
                      }
                      className={chip(trip.groupType === g)}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className={LABEL}>Dietary restrictions</legend>
                <div className="flex flex-wrap gap-2">
                  {[...DIETARY_OPTIONS, "None"].map((d) => {
                    const on =
                      d === "None"
                        ? !trip.dietary.length
                        : trip.dietary.includes(d);
                    return (
                      <button
                        key={d}
                        aria-pressed={on}
                        onClick={() => {
                          if (d === "None") setTrip({ ...trip, dietary: [] });
                          else
                            setTrip({
                              ...trip,
                              dietary: on
                                ? trip.dietary.filter((x) => x !== d)
                                : [...trip.dietary, d],
                            });
                        }}
                        className={chip(on)}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <label className="flex cursor-pointer items-start gap-3 text-[15px]">
                <input
                  type="checkbox"
                  checked={trip.mobility}
                  onChange={(e) =>
                    setTrip({ ...trip, mobility: e.target.checked })
                  }
                  className="mt-0.5 h-[18px] w-[18px] accent-emerald"
                />
                Mobility or accessibility needs (we&apos;ll skip strenuous hikes
                and stair-heavy sites)
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-x-12 sm:grid-cols-2">
              {SLIDER_GROUPS[0].sliders.map((s) => (
                <PrefSlider
                  key={s.key}
                  def={s}
                  value={prefs[s.key]}
                  onChange={(v) => setPrefs({ ...prefs, [s.key]: v })}
                />
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-10">
              {SLIDER_GROUPS.slice(1).map((g) => (
                <section key={g.label}>
                  <p className="via-label mb-5">{g.label}</p>
                  <div className="grid gap-x-12 sm:grid-cols-2">
                    {g.sliders.map((s) => (
                      <PrefSlider
                        key={s.key}
                        def={s}
                        value={prefs[s.key]}
                        onChange={(v) => setPrefs({ ...prefs, [s.key]: v })}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-8">
              <div>
                <div className="mb-4 flex items-baseline justify-between">
                  <label htmlFor="budget" className="text-base font-medium">
                    Daily budget per person (USD)
                  </label>
                  <span className="font-mono text-sm">${trip.budget}</span>
                </div>
                <input
                  id="budget"
                  type="range"
                  min={30}
                  max={600}
                  step={10}
                  value={trip.budget}
                  onChange={(e) =>
                    setTrip({ ...trip, budget: Number(e.target.value) })
                  }
                  className="via-slider"
                  style={{
                    ["--p" as string]: `${((trip.budget - 30) / 570) * 100}%`,
                  }}
                />
                <div className="mt-3 flex justify-between text-sm text-graphite-500">
                  <span>$30 · hostel life</span>
                  <span>$600 · la dolce vita</span>
                </div>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-4 rounded bg-linen px-5 py-5">
                <span className="text-[15px] text-graphite-600">
                  {trip.groupSize} traveler{trip.groupSize > 1 ? "s" : ""} ×{" "}
                  {totalDays} days
                </span>
                <span className="text-2xl tracking-tight">
                  ${(trip.budget * totalDays * trip.groupSize).toLocaleString()}{" "}
                  <span className="text-sm text-graphite-500">
                    estimated total
                  </span>
                </span>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <dl className="border-t border-ink">
                <Row k="Country" v={flavor.name} />
                <Row
                  k="Dates"
                  v={`${formatDate(trip.startDate)} → ${formatDate(trip.endDate)} · ${totalDays} days`}
                />
                <Row
                  k="Route"
                  v={`${trip.startCity || "Rome"} → ${trip.returnTrip ? trip.startCity || "Rome" : trip.endCity || "open"}`}
                />
                <Row
                  k="Group"
                  v={`${trip.groupSize} · ${trip.groupType}${trip.dietary.length ? " · " + trip.dietary.join(", ") : ""}`}
                />
                <Row
                  k="Flights"
                  v={`${trip.originAirport || "—"} → ${trip.arrivalAirport || "—"} · arrive ${trip.arrivalTime.toLowerCase()}${trip.flightCode ? ` · ${trip.flightCode}` : ""}`}
                />
                <Row k="Budget" v={`$${trip.budget} per day, per person`} />
                <Row k="Top priorities" v={topPriorities(prefs)} />
              </dl>
              {status !== "authenticated" && (
                <p className="text-sm text-graphite-500">
                  Sign in with Google to generate and save this trip.
                </p>
              )}
            </div>
          )}

          <div className="mt-12 flex items-center justify-between border-t border-line pt-8">
            <Button
              variant="outline"
              onClick={() => setStep(Math.max(0, step - 1))}
              disabled={step === 0}
            >
              Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button variant="ink" arrow onClick={next} disabled={!stepValid}>
                Continue
              </Button>
            ) : (
              <Button variant="primary" arrow onClick={onGenerate} disabled={loadingOptions}>
                {loadingOptions
                  ? "Finding routes…"
                  : status === "authenticated"
                    ? "See route options"
                    : "Sign in and see routes"}
              </Button>
            )}
          </div>
          <p
            className="mt-4 min-h-[20px] text-right text-sm text-graphite-500"
            aria-live="polite"
          >
            {step === 0 && step0Missing.length > 0
              ? `To continue, add ${listJoin(step0Missing)}.`
              : ""}
          </p>
        </main>
      </div>
      {toast}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-6 border-b border-line py-4 text-[15px]">
      <dt className="text-graphite-500">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function topPriorities(prefs: Preferences): string {
  const experienceKeys = SLIDER_GROUPS[0].sliders.map((s) => s.key);
  return experienceKeys
    .map((k) => ({ k, v: prefs[k] }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 3)
    .map(
      ({ k }) => SLIDER_GROUPS[0].sliders.find((s) => s.key === k)?.label ?? k,
    )
    .join(" · ");
}
