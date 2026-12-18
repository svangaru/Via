import { GLOBE_COUNTRIES } from "@via/core/constants";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { ButtonLink, SectionHead, Chip, Logo } from "@/components/ui/primitives";

const STEPS = [
  {
    n: "01",
    title: "Pick a country on the globe",
    body: "Spin the globe and choose where you're going. Ten of the world's most-visited countries are live.",
  },
  {
    n: "02",
    title: "Tell us what matters",
    body: "Sixteen sliders for food, hikes, nightlife, pace, budget and where you sleep. The whole trip is weighted around them.",
  },
  {
    n: "03",
    title: "Get a day-by-day plan",
    body: "Built from a database of real experiences and live local events, not generic suggestions.",
  },
  {
    n: "04",
    title: "Lock what you love",
    body: "Keep the days you like and regenerate the rest. Every trip is saved to your account.",
  },
];

const SAMPLE = [
  { when: "09:00", what: "Uffizi Gallery", note: "Book the first slot to skip the queue" },
  { when: "13:00", what: "Lunch at Mercato Centrale", note: "Ground-floor stalls, food hall upstairs" },
  { when: "19:30", what: "Sunset at Piazzale Michelangelo", note: "20 minute walk across the Arno" },
];

export function Landing() {
  const live = GLOBE_COUNTRIES.filter((c) => c.active);

  return (
    <div className="min-h-screen bg-white">
      <section className="via-fixed via-grid-dark bg-ink text-white">
        <div className="mx-auto max-w-[1280px] px-6 pb-24 pt-8 md:px-10 md:pb-32">
          <SiteHeader tone="light" />

          <div className="grid gap-16 pt-24 md:pt-32 lg:grid-cols-12 lg:gap-10">
            <div className="via-rise lg:col-span-7">
              <p className="pb-6 font-mono text-[13px] text-graphite-400">ai travel planning · {live.length} countries live</p>
              <h1 className="text-[clamp(52px,8vw,104px)] font-light leading-[0.96] tracking-tightest">
                Plan trips you&apos;ll actually love.
              </h1>
              <p className="mt-8 max-w-[560px] text-lg leading-[1.45] text-graphite-200 md:text-xl">
                Pick a country on the globe, tell us what you care about, and get a day-by-day
                itinerary built from real places and live events.
              </p>
              <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
                <ButtonLink href="/globe" variant="primary" arrow>
                  Plan a trip
                </ButtonLink>
                <ButtonLink href="/group/new" variant="outline-light">
                  Plan with friends
                </ButtonLink>
                <a
                  href="#how"
                  className="border-b border-graphite-400 pb-0.5 text-[15px] text-graphite-200 transition-colors duration-200 hover:border-white hover:text-white"
                >
                  How it works
                </a>
              </div>
              <p className="mt-6 text-sm text-graphite-400">Free · sign in with Google</p>
            </div>

            <div className="via-rise lg:col-span-5 lg:pt-6" style={{ animationDelay: "120ms" }}>
              <article className="rounded border border-graphite-600 bg-[#111112]">
                <div className="flex items-baseline justify-between gap-4 border-b border-graphite-600 px-6 py-5">
                  <div className="flex items-baseline gap-4">
                    <span className="font-mono text-[13px] text-graphite-400">Day 03</span>
                    <span className="text-2xl tracking-tight">Florence</span>
                  </div>
                  <span className="font-mono text-[11px] uppercase tracking-label text-graphite-400">Example</span>
                </div>
                <ul>
                  {SAMPLE.map((s) => (
                    <li key={s.when} className="grid grid-cols-[64px_1fr] gap-4 border-b border-graphite-600 px-6 py-4 last:border-0">
                      <span className="font-mono text-[13px] text-graphite-400">{s.when}</span>
                      <div>
                        <p className="text-[16px] font-medium">{s.what}</p>
                        <p className="mt-1 text-sm text-graphite-400">{s.note}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 border-t border-graphite-600 px-6 py-4">
                  <Chip tone="sand">Train from Rome · 1h 35m</Chip>
                  <span className="inline-flex items-center rounded bg-emerald px-2.5 py-1 text-[13px] text-white">
                    Live event
                  </span>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-[1280px] px-6 py-24 md:px-10 md:py-32">
        <SectionHead index="001" title="How it works" />
        <div className="mt-14 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="flex flex-col gap-3 border-t border-ink pt-6">
              <span className="font-mono text-[13px] text-graphite-500">{s.n}</span>
              <h3 className="text-2xl font-normal leading-[1.15] tracking-tight">{s.title}</h3>
              <p className="text-[15px] leading-[1.5] text-graphite-500">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="via-grid border-y border-line bg-linen">
        <div className="mx-auto max-w-[1280px] px-6 py-24 md:px-10 md:py-32">
          <SectionHead index="002" title="Where you can go" />
          <div className="mt-14 grid gap-px overflow-hidden rounded border border-sand bg-sand sm:grid-cols-2 lg:grid-cols-5">
            {live.map((c, i) => (
              <div key={c.code} className="flex min-h-[140px] flex-col justify-between bg-white p-6">
                <span className="font-mono text-[12px] text-graphite-500">{String(i + 1).padStart(3, "0")}</span>
                <span className="text-2xl tracking-tight">{c.name}</span>
              </div>
            ))}
          </div>
          <p className="mt-8 max-w-[640px] text-[15px] leading-[1.5] text-graphite-500">
            Every plan is grounded in a curated set of experiences for each country, plus events
            happening on your dates.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-6 py-24 md:px-10 md:py-32">
        <div className="flex flex-col items-start gap-10 md:flex-row md:items-end md:justify-between">
          <h2 className="max-w-[760px] text-[clamp(40px,6vw,72px)] font-light leading-[1] tracking-tightest">
            Your next trip starts on the globe.
          </h2>
          <ButtonLink href="/globe" variant="primary" arrow>
            Plan a trip
          </ButtonLink>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-10 text-sm text-graphite-500 md:px-10">
          <Logo className="!text-xl" />
          <span>Built by Sri Vangaru</span>
        </div>
      </footer>
    </div>
  );
}
