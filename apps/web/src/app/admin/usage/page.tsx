import { adminEmails } from "@/server/admin";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@via/db/client";
import { getCurrentUserId } from "@/server/session";
import { formatMicros } from "@via/integrations/pricing";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { optionStats, type OptionStats } from "@via/db/options";

export const dynamic = "force-dynamic";

/**
 * Per-user audit: trips and itineraries created, full trips and day redos run,
 * tokens and dollars spent. Reads the user_usage_totals / user_usage_daily
 * views. Only for emails listed in ADMIN_EMAILS (comma-separated); everyone
 * else gets a 404.
 */


interface TotalsRow {
  userId: string;
  email: string;
  trips: bigint;
  itineraries: bigint;
  full_trips: bigint;
  day_redos: bigint;
  blocked: bigint;
  cache_hits: bigint;
  failures: bigint;
  paid_calls: bigint;
  input_tokens: bigint;
  output_tokens: bigint;
  cache_read_tokens: bigint;
  cache_write_tokens: bigint;
  cost_usd_micros: bigint;
  last_active_day: Date | null;
}

interface DailyRow {
  day: Date;
  full_trips: bigint;
  day_redos: bigint;
  blocked: bigint;
  paid_calls: bigint;
  tokens: bigint;
  cost_usd_micros: bigint;
}

interface RecentRow {
  createdAt: Date;
  email: string;
  kind: string;
  source: string;
  status: string;
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  costUsdMicros: bigint;
  latencyMs: number | null;
}

const n = (v: bigint | number) => Number(v).toLocaleString("en-US");
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "–");

export default async function UsagePage() {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/auth/signin?callbackUrl=/admin/usage");
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!me || !adminEmails().includes(me.email.toLowerCase())) notFound();

  let totals: TotalsRow[] = [];
  let daily: DailyRow[] = [];
  let recent: RecentRow[] = [];
  let error: string | null = null;
  try {
    [totals, daily, recent] = await Promise.all([
      prisma.$queryRaw<TotalsRow[]>`
        SELECT * FROM user_usage_totals
        ORDER BY cost_usd_micros DESC, itineraries DESC, email`,
      prisma.$queryRaw<DailyRow[]>`
        SELECT day, sum(full_trips) AS full_trips, sum(day_redos) AS day_redos, sum(blocked) AS blocked,
               sum(paid_calls) AS paid_calls,
               sum(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens) AS tokens,
               sum(cost_usd_micros) AS cost_usd_micros
        FROM user_usage_daily
        WHERE day > (now() AT TIME ZONE 'UTC')::date - 30
        GROUP BY day ORDER BY day DESC`,
      prisma.$queryRaw<RecentRow[]>`
        SELECT g."createdAt", u.email, g.kind, g.source, g.status, g.model, g."inputTokens", g."outputTokens",
               g."cacheReadTokens", g."costUsdMicros", g."latencyMs"
        FROM generation_logs g JOIN users u ON u.id = g."userId"
        ORDER BY g."createdAt" DESC LIMIT 25`,
    ]);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  // Separate, so a missing phase 4.5 table doesn't hide the usage tables.
  const choices: OptionStats | null = await optionStats().catch(() => null);

  const totalMicros = totals.reduce((s, r) => s + Number(r.cost_usd_micros), 0);
  const th = "px-3 py-2 text-left font-medium text-graphite-500";
  const td = "px-3 py-2 tabular-nums";

  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader cta={false} className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>
      <div className="mx-auto max-w-[1280px] space-y-10 px-6 py-10 text-[14px] text-ink md:px-10">
        <header>
          <h1 className="text-2xl font-semibold">Usage</h1>
          <p className="mt-1 text-graphite-500">
            {totals.length} users · {formatMicros(totalMicros)} spent on Claude all time. Costs are computed from each
            call&apos;s token counts at the prices in packages/integrations/src/pricing.ts.
          </p>
        </header>

        {error && (
          <p className="rounded border border-line bg-linen p-4">
            Couldn&apos;t read the usage views. Has the Phase 3 migration been applied? ({error.slice(0, 200)})
          </p>
        )}

        <section>
          <h2 className="mb-3 text-lg font-semibold">By user</h2>
          <div className="overflow-x-auto rounded border border-line">
            <table className="w-full">
              <thead className="bg-linen">
                <tr>
                  <th className={th}>User</th>
                  <th className={th}>Trips</th>
                  <th className={th}>Itineraries</th>
                  <th className={th}>Full runs</th>
                  <th className={th}>Day redos</th>
                  <th className={th}>Blocked</th>
                  <th className={th}>Fallbacks</th>
                  <th className={th}>Claude calls</th>
                  <th className={th}>Tokens in / out</th>
                  <th className={th}>Cache read</th>
                  <th className={th}>Cost</th>
                  <th className={th}>Last active</th>
                </tr>
              </thead>
              <tbody>
                {totals.map((r) => (
                  <tr key={r.userId} className="border-t border-line">
                    <td className="px-3 py-2">{r.email}</td>
                    <td className={td}>{n(r.trips)}</td>
                    <td className={td}>{n(r.itineraries)}</td>
                    <td className={td}>{n(r.full_trips)}</td>
                    <td className={td}>{n(r.day_redos)}</td>
                    <td className={td}>{n(r.blocked)}</td>
                    <td className={td}>{n(r.failures)}</td>
                    <td className={td}>{n(r.paid_calls)}</td>
                    <td className={td}>
                      {n(r.input_tokens + r.cache_write_tokens)} / {n(r.output_tokens)}
                    </td>
                    <td className={td}>{n(r.cache_read_tokens)}</td>
                    <td className={td}>{formatMicros(r.cost_usd_micros)}</td>
                    <td className={td}>{day(r.last_active_day)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Last 30 days (UTC)</h2>
          <div className="overflow-x-auto rounded border border-line">
            <table className="w-full">
              <thead className="bg-linen">
                <tr>
                  <th className={th}>Day</th>
                  <th className={th}>Full runs</th>
                  <th className={th}>Day redos</th>
                  <th className={th}>Blocked</th>
                  <th className={th}>Claude calls</th>
                  <th className={th}>Tokens</th>
                  <th className={th}>Cost</th>
                </tr>
              </thead>
              <tbody>
                {daily.map((r) => (
                  <tr key={day(r.day)} className="border-t border-line">
                    <td className={td}>{day(r.day)}</td>
                    <td className={td}>{n(r.full_trips)}</td>
                    <td className={td}>{n(r.day_redos)}</td>
                    <td className={td}>{n(r.blocked)}</td>
                    <td className={td}>{n(r.paid_calls)}</td>
                    <td className={td}>{n(r.tokens)}</td>
                    <td className={td}>{formatMicros(r.cost_usd_micros)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Route picks</h2>
          {!choices ? (
            <p className="text-graphite-500">Couldn&apos;t read itinerary_options. Has the phase 4.5 migration been applied?</p>
          ) : (
            <div className="space-y-4">
              <p className="text-graphite-500">
                {choices.picks} picks · {choices.dismissedSets} &ldquo;none of these&rdquo; · {choices.openSets} left
                without a choice
                {choices.medianTimeToChooseMs !== null &&
                  ` · median ${Math.round(choices.medianTimeToChooseMs / 1000)} s to choose`}
                . With no preference, each variant wins about a third of the sets it&apos;s in, and so does each card
                position.
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="overflow-x-auto rounded border border-line">
                  <table className="w-full">
                    <thead className="bg-linen">
                      <tr>
                        <th className={th}>Variant</th>
                        <th className={th}>Shown</th>
                        <th className={th}>Won</th>
                        <th className={th}>Win rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {choices.variants.map((v) => (
                        <tr key={v.variant} className="border-t border-line">
                          <td className="px-3 py-2">{v.variant}</td>
                          <td className={td}>{v.shown}</td>
                          <td className={td}>{v.wins}</td>
                          <td className={td}>{v.shown ? `${Math.round((v.wins / v.shown) * 100)}%` : "–"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="overflow-x-auto rounded border border-line">
                  <table className="w-full">
                    <thead className="bg-linen">
                      <tr>
                        <th className={th}>Card position (sets of three)</th>
                        <th className={th}>Won</th>
                        <th className={th}>Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const total = choices.positions.reduce((t, p) => t + p.wins, 0);
                        return [0, 1, 2].map((pos) => {
                          const wins = choices.positions.find((p) => p.position === pos)?.wins ?? 0;
                          return (
                            <tr key={pos} className="border-t border-line">
                              <td className="px-3 py-2">{["First", "Second", "Third"][pos]}</td>
                              <td className={td}>{wins}</td>
                              <td className={td}>{total ? `${Math.round((wins / total) * 100)}%` : "–"}</td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Latest generations</h2>
          <div className="overflow-x-auto rounded border border-line">
            <table className="w-full">
              <thead className="bg-linen">
                <tr>
                  <th className={th}>When (UTC)</th>
                  <th className={th}>User</th>
                  <th className={th}>Kind</th>
                  <th className={th}>Made by</th>
                  <th className={th}>Status</th>
                  <th className={th}>Model</th>
                  <th className={th}>Tokens in / out (cached)</th>
                  <th className={th}>Cost</th>
                  <th className={th} title="Start to saved, whole request">Total time</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className={td}>{r.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="px-3 py-2">{r.email}</td>
                    <td className="px-3 py-2">{r.kind}</td>
                    <td className="px-3 py-2">{r.source}</td>
                    <td className="px-3 py-2">{r.status}</td>
                    <td className="px-3 py-2">{r.model ?? "–"}</td>
                    <td className={td}>
                      {n(r.inputTokens)} / {n(r.outputTokens)} ({n(r.cacheReadTokens)})
                    </td>
                    <td className={td}>{formatMicros(r.costUsdMicros)}</td>
                    <td className={td}>{r.latencyMs != null ? `${(r.latencyMs / 1000).toFixed(1)} s` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
