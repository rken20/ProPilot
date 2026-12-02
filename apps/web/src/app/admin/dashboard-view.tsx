import Link from "next/link";
import type { ReactNode } from "react";
import { Alert, Badge, PageHeader, StatTile, cx } from "@/components/ui";
import {
  COST_PER_USE,
  FIXED_COSTS_A_MONTH,
  ago,
  aiCostThisMonth,
  change,
  monthlyRecurring,
  nearLimit,
  roughProfitThisMonth,
  share,
  type Dashboard,
  type DashboardBusiness,
} from "@/lib/admin-dashboard";
import { formatPeso } from "@/lib/money";

const COLORS = { a: "var(--chart-listing)", b: "var(--chart-messenger)" } as const;
const num = (n: number) => n.toLocaleString("en-PH");
const pesos = (n: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: Math.abs(n) < 1 ? 3 : Math.abs(n) < 100 ? 2 : 0 }).format(n);
const time = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const shortDay = new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", month: "short", day: "numeric" });
const shortMonth = new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", month: "short" });
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

/** The super admin's view of the whole app. Everything here is read fresh on each visit. */
export function DashboardView({ d, now }: { d: Dashboard; now: Date }) {
  const mrr = monthlyRecurring(d.plans);
  const paying = d.plans.reduce((s, p) => s + p.paying, 0);
  const aiCost = aiCostThisMonth(d.usage);
  const profit = roughProfitThisMonth(d);
  const vsLast = change(d.revenue.this_month, d.revenue.last_month);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        icon3d="chart"
        tone="sky"
        description={`Everyone on MyHomeSeller, the money and the AI use, as of ${time.format(new Date(d.generated_at))}. Months are Manila calendar months.`}
      />

      <Attention a={d.attention} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon="team" tone="sky" label="People" value={num(d.people.total)} note={`${num(d.people.new_7d)} new this week`} />
        <StatTile
          icon="key"
          tone="lavender"
          label="Signed in, 7 days"
          value={num(d.people.signed_in_7d)}
          note={`${num(d.people.signed_in_30d)} in 30 days`}
        />
        <StatTile icon="card" tone="mint" label="Paying" value={num(paying)} note={`${formatPeso(mrr)} a month in plans`} />
        <StatTile
          icon="money"
          tone="lemon"
          label="Money in this month"
          value={formatPeso(d.revenue.this_month)}
          note={vsLast ? `${vsLast} on last month` : `${formatPeso(d.revenue.last_month)} last month`}
        />
      </div>

      <Section title="People" note="Sign-ups each day for the last 30 days">
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <Box>
            <Columns
              rows={d.signups.map((s) => ({ label: shortDay.format(new Date(`${s.day}T00:00:00Z`)), a: s.sellers, b: s.buyers }))}
              names={{ a: "Sellers", b: "Buyers" }}
              caption="Sign-ups per day"
            />
          </Box>
          <Box>
            <Facts
              rows={[
                ["Sellers and agents", num(d.people.sellers)],
                ["Buyers", num(d.people.buyers)],
                ["New today", num(d.people.new_today)],
                ["New, 7 days", num(d.people.new_7d)],
                ["New, 30 days", num(d.people.new_30d)],
                ["Signed in today", num(d.people.signed_in_1d)],
                ["Signed in, 30 days", num(d.people.signed_in_30d)],
                ["Restricted", num(d.people.restricted)],
              ]}
            />
            <p className="mt-3 text-xs text-muted">
              Sign-ins count when someone last logged in. A person who stays signed in shows the day they logged in, not the days since.
            </p>
          </Box>
        </div>
      </Section>

      <Section title="Plans and money" note="Paid means a confirmed GCash payment covers today">
        <div className="grid gap-4 lg:grid-cols-2">
          <Box className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="text-xs whitespace-nowrap text-muted">
                <tr className="border-b border-line">
                  <th className="px-4 py-3 text-left font-medium">Plan</th>
                  <th className="px-4 py-3 text-right font-medium">Price</th>
                  <th className="px-4 py-3 text-right font-medium">On it</th>
                  <th className="px-4 py-3 text-right font-medium">Paid</th>
                  <th className="px-4 py-3 text-right font-medium">Given</th>
                </tr>
              </thead>
              <tbody>
                {d.plans.map((p) => {
                  const on = p.businesses + p.buyers;
                  return (
                    <tr key={p.code} className="border-b border-line last:border-0">
                      <td className="px-4 py-3 font-semibold text-ink">{p.name}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{p.price_minor ? formatPeso(p.price_minor) : "Free"}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{num(on)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{p.price_minor ? num(p.paying) : "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{p.price_minor ? num(on - p.paying) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="border-t border-line px-4 py-3 text-xs text-muted">
              &ldquo;On it&rdquo; counts businesses and buyer accounts. &ldquo;Given&rdquo; are plans you turned on for free or that no current payment
              covers.
            </p>
          </Box>
          <Box>
            <Columns
              rows={d.revenue_by_month.map((m) => ({ label: shortMonth.format(new Date(`${m.month}-01T00:00:00Z`)), a: m.plans, b: m.credits }))}
              names={{ a: "Plans", b: "AI credits" }}
              caption="GCash money in per month"
              format={formatPeso}
              min={100000}
            />
            <Facts
              className="mt-4"
              rows={[
                ["This month, plans", formatPeso(d.revenue.plans_this_month)],
                ["This month, AI credits", formatPeso(d.revenue.credits_this_month)],
                ["Last month", formatPeso(d.revenue.last_month)],
                ["All time", `${formatPeso(d.revenue.all_time)} from ${plural(d.revenue.payments_all_time, "payment")}`],
              ]}
            />
          </Box>
        </div>
      </Section>

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Profit this month" note="An estimate">
          <Box>
            <Facts
              rows={[
                ["GCash money in", pesos(d.revenue.this_month / 100)],
                ["AI cost, estimated", `− ${pesos(aiCost)}`],
                ["Fixed costs", `− ${pesos(FIXED_COSTS_A_MONTH)}`],
              ]}
            />
            <p
              className={cx(
                "mt-3 flex items-baseline justify-between border-t border-line pt-3 font-bold",
                profit < 0 ? "text-hot" : "text-brand-700",
              )}
            >
              <span>Rough profit</span>
              <span className="text-xl tabular-nums">{profit < 0 ? `− ${pesos(-profit)}` : pesos(profit)}</span>
            </p>
            <p className="mt-3 text-xs text-muted">
              AI cost counts replies at {pesos(COST_PER_USE.reply)}, Ask questions at {pesos(COST_PER_USE.ask)}, price checks at{" "}
              {pesos(COST_PER_USE.priceCheck)} and video ads at {pesos(COST_PER_USE.videoAd)} each, the typical costs in your cost Sheet. Listing
              writing, the reply helper, follow-ups and the lead qualifier aren&apos;t counted one by one, so the real AI cost is a little higher.
              Fixed costs are Vercel, Supabase, the domain and Resend for a whole month.
            </p>
          </Box>
        </Section>

        <Section title="AI and features this month">
          <Box>
            <Facts
              rows={[
                [
                  "AI replies on Messenger",
                  `${num(d.usage.ai_replies)}${d.usage.ai_replies_last_month ? ` (${num(d.usage.ai_replies_last_month)} last month)` : ""}`,
                ],
                ["Ask MyHomeSeller questions", num(d.usage.ask)],
                ["Price checks", num(d.usage.price_checks)],
                ["Video ads made", num(d.usage.video_ads)],
                ["AI credits bought", num(d.usage.credits_sold)],
                ["AI credits used", num(d.usage.credits_used)],
                ["AI credits unused, not expired", num(d.usage.credits_left)],
              ]}
            />
          </Box>
        </Section>
      </div>

      <Section title="What sellers did this month">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Mini label="Listings" value={num(d.activity.listings)} note={`${num(d.activity.public_listings)} public, ${num(d.activity.new_listings)} new`} />
          <Mini label="New leads" value={num(d.activity.new_leads)} note={`${plural(d.activity.deals_won, "deal")} won`} />
          <Mini label="New Messenger chats" value={num(d.activity.new_chats)} note={`${plural(d.activity.viewing_requests, "viewing request")}`} />
          <Mini label="Facebook posts" value={num(d.activity.facebook_posts)} note="Published" />
          <Mini
            label="Boosts running"
            value={num(d.activity.boosts_running)}
            note={`${formatPeso(d.activity.boost_spend_minor)} spent, from sellers' own ad accounts`}
          />
        </div>
      </Section>

      <Businesses list={d.businesses} now={now} />
    </div>
  );
}

function Attention({ a }: { a: Dashboard["attention"] }) {
  const items: { n: number; text: string; href?: string }[] = [
    { n: a.pending_payments, text: plural(a.pending_payments, "GCash payment") + " to check", href: "/admin/payments" },
    { n: a.open_reports, text: plural(a.open_reports, "listing report") + " open", href: "/admin/reports" },
    { n: a.pending_verifications, text: plural(a.pending_verifications, "seller") + " waiting to be verified", href: "/admin/verification" },
    { n: a.unverified_selling, text: plural(a.unverified_selling, "unverified seller") + " with public listings", href: "/admin/accounts" },
    { n: a.failed_posts_7d, text: plural(a.failed_posts_7d, "Facebook post") + " failed this week" },
    { n: a.failed_boosts_7d, text: plural(a.failed_boosts_7d, "boost") + " failed this week" },
    { n: a.agent_errors_1d, text: plural(a.agent_errors_1d, "AI agent run") + " failed today" },
    { n: a.restricted, text: plural(a.restricted, "restricted account"), href: "/admin/accounts" },
  ].filter((i) => i.n > 0);
  if (!items.length) return <Alert tone="success">Nothing needs a look right now.</Alert>;
  return (
    <section aria-labelledby="attention" className="rounded-2xl border border-hot/20 bg-hot-50/60 p-4">
      <h2 id="attention" className="text-sm font-bold text-ink">
        Needs a look
      </h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {items.map((i) => (
          <li key={i.text}>
            {i.href ? (
              <Link href={i.href} className="inline-flex rounded-full bg-white px-3 py-1 text-sm font-semibold text-ink ring-1 ring-line hover:bg-grape-50">
                {i.text} →
              </Link>
            ) : (
              <span className="inline-flex rounded-full bg-white px-3 py-1 text-sm text-ink ring-1 ring-line">{i.text}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Businesses({ list, now }: { list: DashboardBusiness[]; now: Date }) {
  const near = list.filter(nearLimit).length;
  return (
    <Section
      title="Businesses"
      note={`Busiest first this month${list.length >= 100 ? ", the top 100" : ""}${near ? `. ${plural(near, "business", "businesses")} at 80% or more of an AI allowance` : ""}`}
    >
      {list.length ? (
        <Box className="overflow-x-auto p-0">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="text-xs whitespace-nowrap text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-3 text-left font-medium">Business</th>
                <th className="px-4 py-3 text-left font-medium">Plan</th>
                <th className="px-4 py-3 text-left font-medium">AI replies</th>
                <th className="px-4 py-3 text-left font-medium">Ask</th>
                <th className="px-4 py-3 text-right font-medium">Credits</th>
                <th className="px-4 py-3 text-right font-medium">Listings</th>
                <th className="px-4 py-3 text-right font-medium">New leads</th>
                <th className="px-4 py-3 text-right font-medium">Team</th>
                <th className="px-4 py-3 text-left font-medium">Last sign-in</th>
              </tr>
            </thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id} className={cx("border-b border-line last:border-0", nearLimit(b) && "bg-tile-peach/50")}>
                  <td className="px-4 py-3">
                    <Link href={`/admin/accounts?q=${encodeURIComponent(b.name)}`} className="font-semibold text-ink hover:underline">
                      {b.name}
                    </Link>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {b.verified ? <Badge tone="brand">Verified</Badge> : null}
                      {b.restricted ? <Badge tone="hot">Restricted</Badge> : null}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-ink">{b.plan_name}</span>
                    <span className="block text-xs text-muted">{b.plan === "free" ? "No plan" : b.paying ? "Paid" : "Given"}</span>
                  </td>
                  <td className="px-4 py-3">
                    <Allowance used={b.replies} limit={b.replies_limit} />
                  </td>
                  <td className="px-4 py-3">
                    <Allowance used={b.asks} limit={b.asks_limit} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{num(b.credits)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{num(b.listings)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{num(b.leads)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{num(b.members)}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted">{ago(b.last_sign_in, now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Box>
      ) : (
        <p className="rounded-2xl border border-dashed border-line bg-white/60 px-5 py-8 text-center text-sm text-muted">No businesses yet.</p>
      )}
    </Section>
  );
}

/** Used of a monthly allowance, with a thin bar that turns orange at 80%. */
function Allowance({ used, limit }: { used: number; limit: number | null }) {
  const s = share(used, limit);
  if (limit === 0 && used === 0) return <span className="text-muted">Not on plan</span>;
  return (
    <div className="min-w-28">
      <span className="tabular-nums text-ink">
        {num(used)}
        <span className="text-muted">{limit === null ? " · no limit" : ` of ${num(limit)}`}</span>
      </span>
      {s !== null ? (
        <div className="mt-1 h-1.5 rounded-full bg-zinc-100" aria-hidden>
          <div
            className="h-1.5 rounded-full"
            style={{ width: `${Math.min(100, s * 100)}%`, background: s >= 0.8 ? COLORS.b : COLORS.a }}
          />
        </div>
      ) : null}
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        {note ? <p className="text-xs text-muted">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Box({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-2xl border border-line bg-white p-5 shadow-[var(--shadow-card)]", className)}>{children}</div>;
}

function Facts({ rows, className }: { rows: [string, string][]; className?: string }) {
  return (
    <dl className={cx("divide-y divide-line text-sm", className)}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
          <dt className="text-muted">{k}</dt>
          <dd className="text-right font-semibold text-ink tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Mini({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </div>
  );
}

function niceMax(n: number): number {
  if (n <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= n) return m * step;
  return n;
}

/** Stacked columns of two series, with a legend, a 2px gap between segments, hover titles and a table for screen readers. */
function Columns({
  rows,
  names,
  caption,
  format = num,
  min = 4,
}: {
  rows: { label: string; a: number; b: number }[];
  names: { a: string; b: string };
  caption: string;
  format?: (n: number) => string;
  /** The smallest top of the scale, so an empty chart still reads sensibly. */
  min?: number;
}) {
  const top = niceMax(Math.max(min, ...rows.map((r) => r.a + r.b)));
  const every = Math.max(1, Math.ceil(rows.length / 6));
  return (
    <figure>
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-muted">
        <Legend color={COLORS.a} label={names.a} />
        <Legend color={COLORS.b} label={names.b} />
      </div>
      <div className="relative flex h-44 gap-[2px] pl-14" aria-hidden="true">
        {[0, top / 2, top].map((t) => (
          <div key={t} className="absolute right-0 left-14 border-t border-zinc-100" style={{ bottom: `${(t / top) * 100}%` }}>
            <span className="absolute -left-14 w-12 -translate-y-1/2 text-right text-xs tabular-nums text-muted">{format(t)}</span>
          </div>
        ))}
        {rows.map((r) => {
          const total = r.a + r.b;
          return (
            <div
              key={r.label}
              title={`${r.label}: ${format(r.a)} ${names.a.toLowerCase()}, ${format(r.b)} ${names.b.toLowerCase()}`}
              className="group relative flex h-full flex-1 flex-col justify-end"
            >
              <div
                className="mx-auto flex w-full max-w-8 flex-col justify-end gap-[2px] transition-opacity group-hover:opacity-80"
                style={{ height: `${(total / top) * 100}%` }}
              >
                {r.b ? <div className="rounded-t" style={{ flexGrow: r.b, background: COLORS.b }} /> : null}
                {r.a ? <div className={cx(!r.b && "rounded-t")} style={{ flexGrow: r.a, background: COLORS.a }} /> : null}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-[2px] pl-14 text-xs text-muted" aria-hidden="true">
        {rows.map((r, i) => (
          <span key={r.label} className="relative h-4 flex-1">
            {i % every === 0 ? (
              // On phones only every other label shows, so dates don't run into each other.
              <span className={cx("absolute left-1/2 -translate-x-1/2 whitespace-nowrap", (i / every) % 2 === 1 && "max-sm:hidden")}>{r.label}</span>
            ) : null}
          </span>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th>When</th>
              <th>{names.a}</th>
              <th>{names.b}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>{format(r.a)}</td>
                <td>{format(r.b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2.5 rounded-sm" style={{ background: color }} />
      {label}
    </span>
  );
}
