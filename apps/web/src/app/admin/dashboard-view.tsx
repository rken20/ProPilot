import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Ban,
  BarChart3,
  Bell,
  Bot,
  Building2,
  CircleCheck,
  Clapperboard,
  Coins,
  CreditCard,
  Flag,
  LayoutDashboard,
  LogIn,
  Megaphone,
  MessageCircle,
  PhilippinePeso,
  Rocket,
  ShieldQuestion,
  Sparkles,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import { CountUp } from "@/components/count-up";
import { Action, Panel, Row, Stat } from "@/components/dashboard-kit";
import { Icon3d, type Icon3dName } from "@/components/icon-3d";
import { Badge, IconTile, StatTile, cx, titleCase, type Pastel } from "@/components/ui";
import {
  COST_PER_USE,
  FIXED_COSTS_A_MONTH,
  ago,
  aiCostThisMonth,
  monthlyRecurring,
  nearLimit,
  roughProfitThisMonth,
  share,
  type Dashboard,
  type DashboardBusiness,
} from "@/lib/admin-dashboard";
import { changePct } from "@/lib/dashboard-stats";
import { formatPeso } from "@/lib/money";

const COLORS = { a: "var(--chart-listing)", b: "var(--chart-messenger)" } as const;
const num = (n: number) => n.toLocaleString("en-PH");
const pesos = (n: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: Math.abs(n) < 1 ? 3 : Math.abs(n) < 100 ? 2 : 0 }).format(n);
const time = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
const shortDay = new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", month: "short", day: "numeric" });
const shortMonth = new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", month: "short" });
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const step = (i: number) => ({ "--i": i }) as CSSProperties;

/** Each plan's 3D icon and tile, as on the Billing page. */
const PLAN_LOOK: Record<string, { icon: Icon3dName; tone: Pastel }> = {
  free: { icon: "key", tone: "lemon" },
  basic: { icon: "house", tone: "mint" },
  pro: { icon: "rocket", tone: "lavender" },
  agency: { icon: "trophy", tone: "peach" },
};

type Todo = { n: number; title: string; detail: string; href?: string; icon: LucideIcon; tone: string };

/** What is waiting on the admin, most pressing first. Only the ones with something in them. */
function todos(a: Dashboard["attention"]): Todo[] {
  return [
    { n: a.pending_payments, title: `${plural(a.pending_payments, "GCash payment")} to check`, detail: "Confirm it in GCash, then turn the plan on", href: "/admin/payments", icon: PhilippinePeso, tone: "bg-[#12a356]" },
    { n: a.pending_verifications, title: `${plural(a.pending_verifications, "seller")} waiting to be verified`, detail: "Open their documents and decide", href: "/admin/verification", icon: BadgeCheck, tone: "bg-[#2f6fed]" },
    { n: a.open_reports, title: `${plural(a.open_reports, "listing report")} open`, detail: "From visitors or the app's own checks", href: "/admin/reports", icon: Flag, tone: "bg-[#d7353b]" },
    { n: a.unverified_selling, title: `${plural(a.unverified_selling, "unverified seller")} with public listings`, detail: "Selling in public without the Verified mark", href: "/admin/accounts", icon: ShieldQuestion, tone: "bg-[#e2700c]" },
    { n: a.failed_posts_7d, title: `${plural(a.failed_posts_7d, "Facebook post")} failed this week`, detail: "Sellers saw the reason on their side", icon: Megaphone, tone: "bg-[#2f7af5]" },
    { n: a.failed_boosts_7d, title: `${plural(a.failed_boosts_7d, "boost")} failed this week`, detail: "Facebook refused the ad or the payment", icon: Rocket, tone: "bg-[#7c4ff0]" },
    { n: a.agent_errors_1d, title: `${plural(a.agent_errors_1d, "AI agent run")} failed today`, detail: "The daily lead work didn't finish", icon: Bot, tone: "bg-[#5a31c7]" },
    { n: a.restricted, title: plural(a.restricted, "restricted account"), detail: "They can't open their business", href: "/admin/accounts", icon: Ban, tone: "bg-[#64748b]" },
  ].filter((t) => t.n > 0);
}

/**
 * The super admin's view of the whole app, built from the same tiles, panels
 * and icons as the seller's dashboard. Everything here is read fresh on each visit.
 */
export function DashboardView({ d, now, greetingText, dateText, name }: { d: Dashboard; now: Date; greetingText: string; dateText: string; name: string }) {
  const mrr = monthlyRecurring(d.plans);
  const paying = d.plans.reduce((s, p) => s + p.paying, 0);
  const aiCost = aiCostThisMonth(d.usage);
  const profit = roughProfitThisMonth(d);
  const waiting = todos(d.attention);
  const first = waiting.find((t) => t.href);
  const allClear = waiting.length === 0;

  return (
    <div className="pp-stagger space-y-5">
      {/* Greeting */}
      <header style={step(0)} className="relative isolate">
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static art */}
        <img
          src="/images/dashboard/house.webp"
          alt=""
          width={1600}
          height={893}
          className="pointer-events-none absolute -top-10 right-4 -z-10 h-32 w-auto max-w-none opacity-60 select-none [mask-image:radial-gradient(ellipse_at_55%_55%,black_30%,transparent_70%)] max-lg:hidden"
        />
        <h1 className="text-[1.6rem] leading-tight font-extrabold tracking-tight text-balance sm:text-[1.9rem]">
          {titleCase(greetingText)}
          {name ? `, ${name}` : ""}!
        </h1>
        <p className="mt-1 text-sm text-muted">
          Here&apos;s how MyHomeSeller is doing. {dateText}, as of {time.format(new Date(d.generated_at))}.
        </p>
      </header>

      {/* Key numbers */}
      <section style={step(1)} aria-label="Key numbers" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat
          icon={Users}
          circle="from-[#3b82f6] to-[#1d4ed8]"
          tile="bg-tile-sky"
          label="People Signed Up"
          chevron
          value={<CountUp value={d.people.total} />}
          note={`${num(d.people.new_7d)} new this week`}
          href="/admin/accounts"
        />
        <Stat
          icon={LogIn}
          circle="from-[#8b5cf6] to-[#5b34c9]"
          tile="bg-tile-lavender"
          label="Signed In, 7 Days"
          value={<CountUp value={d.people.signed_in_7d} />}
          note={`${num(d.people.signed_in_30d)} in 30 days`}
        />
        <Stat
          icon={BadgeCheck}
          circle="from-[#22b866] to-[#0b8a47]"
          tile="bg-tile-mint"
          label="Paying Subscribers"
          value={<CountUp value={paying} />}
          note={`${formatPeso(mrr)} a month in plans`}
          href="/admin/payments"
        />
        <Stat
          icon={PhilippinePeso}
          circle="from-[#e8780c] to-[#c2540a]"
          tile="bg-tile-peach"
          label="Money In This Month"
          chevron
          value={<CountUp value={d.revenue.this_month} peso />}
          trend={changePct(d.revenue.this_month, d.revenue.last_month)}
          note={d.revenue.last_month ? "vs last month" : "GCash, confirmed"}
          href="/admin/payments"
        />
      </section>

      {/* What needs the admin, as the hero and its list */}
      <div style={step(2)} className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <section
          aria-labelledby="look-title"
          className="relative isolate flex flex-col overflow-hidden rounded-[2rem] border border-[var(--hero-line)] bg-[var(--hero-wash)] text-[var(--hero-ink)] shadow-[var(--shadow-card)] sm:min-h-64 sm:flex-row sm:items-center xl:col-span-3"
        >
          <div aria-hidden className="relative h-44 shrink-0 sm:absolute sm:inset-0 sm:-z-10 sm:h-auto">
            {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static art */}
            <img src="/images/dashboard/house.webp" alt="" width={1600} height={893} className="size-full object-cover object-[30%_55%]" />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent from-55% to-[var(--hero-wash)] to-100% sm:bg-gradient-to-r sm:from-transparent sm:from-25% sm:via-[var(--hero-wash)]/90 sm:via-50% sm:to-[var(--hero-wash)] sm:to-68%" />
            {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static art */}
            <img
              src="/images/dashboard/mascot.webp"
              alt=""
              width={641}
              height={720}
              className="absolute -bottom-2 left-4 h-[9.5rem] w-auto drop-shadow-[0_16px_22px_rgb(10_31_77/0.35)] sm:bottom-0 sm:left-3 sm:h-[82%]"
            />
          </div>
          <div className="relative min-w-0 p-5 pt-4 sm:ml-auto sm:w-[52%] sm:py-6 sm:pl-0 sm:pr-7">
            <h2 id="look-title" className="text-[1.45rem] leading-[1.15] font-extrabold tracking-tight text-balance sm:text-[1.7rem]">
              {allClear ? "You're All Caught Up!" : waiting.length === 1 ? "1 Thing Needs a Look" : `${waiting.length} Things Need a Look`}
            </h2>
            <p
              className={cx(
                "mt-2.5 inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-sm font-bold",
                allClear ? "border-[#9fdcb8] bg-[#e2f6ea] text-[#0a6d39]" : "border-[#f5c98f] bg-[#fdeedd] text-[#8a4a06]",
              )}
            >
              {allClear ? <CircleCheck className="size-4.5 fill-[#12a356] text-white" aria-hidden /> : <Bell className="size-4" aria-hidden />}
              {allClear ? "Nothing waiting" : "Waiting on you"}
            </p>
            <p className="mt-2.5 max-w-md text-sm opacity-85">
              {allClear
                ? `No payments, documents or reports are waiting. ${plural(d.people.total, "person", "people")} and ${plural(d.businesses.length, "business", "businesses")} are on MyHomeSeller.`
                : first
                  ? `Start here: ${first.title}. Sellers wait longest on payments and verification.`
                  : "Nothing here needs a decision from you, but something went wrong for a seller. The list has the details."}
            </p>
            <Link
              href={first?.href ?? "/admin/accounts"}
              className="pp-bounce mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-[#1565e6] px-5 text-sm font-bold text-white shadow-[0_8px_18px_-8px_rgb(21_101_230/0.8)] hover:bg-[#0f52c4]"
            >
              {first ? (first.href === "/admin/payments" ? "Check Payments" : first.href === "/admin/verification" ? "Review Sellers" : first.href === "/admin/reports" ? "Open Reports" : "Open Accounts") : "Open Accounts"}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>

        <Panel className="xl:col-span-2" icon={<Bell className="size-5 fill-[#fbbf24] text-[#fbbf24]" aria-hidden />} title="Needs a Look">
          {waiting.length ? (
            <ul className="divide-y divide-line px-5">
              {waiting.map((t) => (
                <li key={t.title}>
                  <Row
                    href={t.href}
                    icon={
                      <span className={cx("grid size-9 shrink-0 place-items-center rounded-full text-white", t.tone)}>
                        <t.icon className="size-5" aria-hidden />
                      </span>
                    }
                    title={t.title}
                    detail={t.detail}
                    when={t.href ? "Open" : ""}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid flex-1 place-items-center px-5 py-8 text-center">
              <div>
                <Icon3d name="party" size={56} className="mx-auto" />
                <p className="mt-2 font-bold text-ink">Nothing needs a look right now</p>
                <p className="mt-0.5 text-sm text-muted">Payments, documents and reports show up here.</p>
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* Sign-ups, and shortcuts */}
      <div style={step(3)} className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <section aria-labelledby="signups-title" className="rounded-[1.5rem] border border-line bg-white p-5 shadow-[var(--shadow-card)] xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BarChart3 className="size-6 text-grape-600" strokeWidth={3} aria-hidden />
              <h2 id="signups-title" className="text-lg font-extrabold tracking-tight">
                New Sign-ups
              </h2>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <span className="rounded-full border border-line px-3 py-1 font-semibold">Last 30 Days</span>
              <Link href="/admin/accounts" className="font-bold text-grape-700 hover:underline">
                All accounts
              </Link>
            </div>
          </div>
          <div className="mt-4">
            <Columns
              rows={d.signups.map((s) => ({ label: shortDay.format(new Date(`${s.day}T00:00:00Z`)), a: s.sellers, b: s.buyers }))}
              names={{ a: "Sellers", b: "Buyers" }}
              caption="Sign-ups per day"
            />
          </div>
          <ul className="mt-4 flex flex-wrap gap-2 text-sm">
            <Chip label="Sellers and agents" value={num(d.people.sellers)} />
            <Chip label="Buyers" value={num(d.people.buyers)} />
            <Chip label="New today" value={num(d.people.new_today)} />
            <Chip label="New, 30 days" value={num(d.people.new_30d)} />
            <Chip label="Signed in today" value={num(d.people.signed_in_1d)} />
          </ul>
          <p className="mt-3 text-xs text-muted">Sign-ins count the day someone last logged in, so a person who stays signed in shows that day only.</p>
        </section>

        <Panel className="xl:col-span-2" icon={<Rocket className="size-5" aria-hidden />} title="Quick Actions">
          <div className="grid flex-1 auto-rows-fr grid-cols-2 gap-2.5 p-3.5">
            <Action
              href="/admin/payments"
              icon={PhilippinePeso}
              tone="from-[#12a356] to-[#0b7a3f]"
              label="Check Payments"
              note={d.attention.pending_payments ? `${num(d.attention.pending_payments)} waiting` : undefined}
            />
            <Action
              href="/admin/verification"
              icon={BadgeCheck}
              tone="from-[#2f7af5] to-[#1a5fe0]"
              label="Verify Sellers"
              note={d.attention.pending_verifications ? `${num(d.attention.pending_verifications)} waiting` : undefined}
            />
            <Action href="/admin/accounts" icon={UserCog} tone="from-[#1a4bb0] to-[#0c2563]" label="Accounts and Plans" />
            <Action
              href="/admin/reports"
              icon={Flag}
              tone="from-[#e8780c] to-[#c2540a]"
              label="Listing Reports"
              note={d.attention.open_reports ? `${num(d.attention.open_reports)} open` : undefined}
            />
            <Action href="/app" icon={LayoutDashboard} tone="from-[#7c4ff0] to-[#5a31c7]" label="Back to My Own Dashboard" className="col-span-2" />
          </div>
        </Panel>
      </div>

      {/* Plans, and money */}
      <div style={step(4)} className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel icon={<CreditCard className="size-5" aria-hidden />} title="Plans" action={{ href: "/admin/payments", label: "Payments" }}>
          <ul className="divide-y divide-line px-5">
            {d.plans.map((p) => {
              const on = p.businesses + p.buyers;
              const look = PLAN_LOOK[p.code] ?? { icon: "heart" as const, tone: "pink" as const };
              return (
                <li key={p.code} className="flex items-center gap-3.5 py-3">
                  <IconTile name={look.icon} tone={look.tone} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-ink">{p.name}</p>
                    <p className="text-xs text-muted">{p.price_minor ? `${formatPeso(p.price_minor)} a month` : "No charge"}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl leading-none font-extrabold tracking-tight text-ink tabular-nums">{num(on)}</p>
                    <p className="mt-1 text-xs text-muted">{p.price_minor ? `${num(p.paying)} paid · ${num(on - p.paying)} given` : "on it"}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-line px-5 py-3 text-xs text-muted">
            Counts businesses and buyer accounts. &ldquo;Paid&rdquo; means a confirmed GCash payment covers today; &ldquo;given&rdquo; are plans you turned on for
            free.
          </p>
        </Panel>

        <section aria-labelledby="money-title" className="rounded-[1.5rem] border border-line bg-white p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-3">
            <Icon3d name="money" size={40} />
            <div>
              <h2 id="money-title" className="text-lg font-extrabold tracking-tight">
                Money In
              </h2>
              <p className="text-xs text-muted">Confirmed GCash payments, last 6 months</p>
            </div>
          </div>
          <div className="mt-4">
            <Columns
              rows={d.revenue_by_month.map((m) => ({ label: shortMonth.format(new Date(`${m.month}-01T00:00:00Z`)), a: m.plans, b: m.credits }))}
              names={{ a: "Plans", b: "AI credits" }}
              caption="GCash money in per month"
              format={formatPeso}
              min={100000}
            />
          </div>
          <ul className="mt-4 flex flex-wrap gap-2 text-sm">
            <Chip label="Plans this month" value={formatPeso(d.revenue.plans_this_month)} />
            <Chip label="AI credits this month" value={formatPeso(d.revenue.credits_this_month)} />
            <Chip label="Last month" value={formatPeso(d.revenue.last_month)} />
            <Chip label="All time" value={`${formatPeso(d.revenue.all_time)} · ${plural(d.revenue.payments_all_time, "payment")}`} />
          </ul>
        </section>
      </div>

      {/* Profit, and AI use */}
      <div style={step(5)} className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section aria-labelledby="profit-title" className="rounded-[1.5rem] border border-line bg-white p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-3">
            <Icon3d name="chart" size={40} />
            <div>
              <h2 id="profit-title" className="text-lg font-extrabold tracking-tight">
                Profit This Month
              </h2>
              <p className="text-xs text-muted">An estimate</p>
            </div>
          </div>
          <dl className="mt-4 divide-y divide-line text-sm">
            <Fact label="GCash money in" value={pesos(d.revenue.this_month / 100)} />
            <Fact label="AI cost, estimated" value={`− ${pesos(aiCost)}`} />
            <Fact label="Fixed costs" value={`− ${pesos(FIXED_COSTS_A_MONTH)}`} />
          </dl>
          <p className={cx("mt-3 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 font-extrabold", profit < 0 ? "bg-hot-50 text-hot" : "bg-tile-mint text-brand-700")}>
            <span>Rough profit</span>
            <span className="text-2xl tracking-tight tabular-nums">{profit < 0 ? `− ${pesos(-profit)}` : pesos(profit)}</span>
          </p>
          <p className="mt-3 text-xs text-muted">
            AI cost counts replies at {pesos(COST_PER_USE.reply)}, Ask questions at {pesos(COST_PER_USE.ask)}, price checks at {pesos(COST_PER_USE.priceCheck)} and
            video ads at {pesos(COST_PER_USE.videoAd)} each, the typical costs in your cost Sheet. Listing writing, the reply helper, follow-ups and the lead
            qualifier aren&apos;t counted one by one, so the real AI cost is a little higher. Fixed costs are Vercel, Supabase, the domain and Resend for a whole
            month.
          </p>
        </section>

        <Panel icon={<Bot className="size-5" aria-hidden />} title="AI and Features This Month">
          <ul className="divide-y divide-line px-5">
            <Use
              icon={MessageCircle}
              tone="bg-[#12a356]"
              label="AI replies on Messenger"
              value={num(d.usage.ai_replies)}
              note={d.usage.ai_replies_last_month ? `${num(d.usage.ai_replies_last_month)} last month` : undefined}
            />
            <Use icon={Sparkles} tone="bg-[#7c4ff0]" label="Ask MyHomeSeller questions" value={num(d.usage.ask)} />
            <Use icon={PhilippinePeso} tone="bg-[#1a4bb0]" label="Price checks" value={num(d.usage.price_checks)} />
            <Use icon={Clapperboard} tone="bg-[#e2700c]" label="Video ads made" value={num(d.usage.video_ads)} />
            <Use
              icon={Coins}
              tone="bg-[#0e97a9]"
              label="AI credits bought"
              value={num(d.usage.credits_sold)}
              note={`${num(d.usage.credits_used)} used · ${num(d.usage.credits_left)} left, not expired`}
            />
          </ul>
        </Panel>
      </div>

      {/* What sellers did */}
      <section style={step(6)} aria-labelledby="sellers-title">
        <h2 id="sellers-title" className="mb-3 flex items-center gap-2.5 text-lg font-extrabold tracking-tight">
          <Icon3d name="houses" size={30} /> What Sellers Did This Month
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <StatTile icon="house" tone="sky" label="Listings" value={num(d.activity.listings)} note={`${num(d.activity.public_listings)} public · ${num(d.activity.new_listings)} new`} />
          <StatTile icon="target" tone="mint" label="New Leads" value={num(d.activity.new_leads)} note={`${plural(d.activity.deals_won, "deal")} won`} />
          <StatTile icon="chat" tone="lavender" label="Messenger Chats" value={num(d.activity.new_chats)} note={plural(d.activity.viewing_requests, "viewing request")} />
          <StatTile icon="megaphone" tone="peach" label="Facebook Posts" value={num(d.activity.facebook_posts)} note="Published" />
          <StatTile
            icon="rocket"
            tone="pink"
            label="Boosts Running"
            value={num(d.activity.boosts_running)}
            note={`${formatPeso(d.activity.boost_spend_minor)} spent, from sellers' own ad accounts`}
          />
        </div>
      </section>

      <div style={step(7)}>
        <Businesses list={d.businesses} now={now} />
      </div>
    </div>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <li className="rounded-full bg-grape-50 px-3 py-1 text-muted">
      {label} <span className="font-bold text-ink tabular-nums">{value}</span>
    </li>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-2 first:pt-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-semibold text-ink tabular-nums">{value}</dd>
    </div>
  );
}

/** One counted thing in the AI panel: a round colored icon, what it is, and the number. */
function Use({ icon: Icon, tone, label, value, note }: { icon: LucideIcon; tone: string; label: string; value: string; note?: string }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className={cx("grid size-9 shrink-0 place-items-center rounded-full text-white", tone)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold text-ink">{label}</span>
        {note ? <span className="block text-xs text-muted">{note}</span> : null}
      </span>
      <span className="text-xl font-extrabold tracking-tight text-ink tabular-nums">{value}</span>
    </li>
  );
}

function Businesses({ list, now }: { list: DashboardBusiness[]; now: Date }) {
  const near = list.filter(nearLimit).length;
  return (
    <Panel icon={<Building2 className="size-5" aria-hidden />} title="Businesses" action={{ href: "/admin/accounts", label: "All Accounts" }}>
      <p className="border-b border-line px-5 py-2.5 text-xs text-muted">
        Busiest first this month{list.length >= 100 ? ", the top 100" : ""}.
        {near ? ` ${plural(near, "business is", "businesses are")} at 80% or more of an AI allowance, shaded below.` : ""}
      </p>
      {list.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[58rem] text-sm">
            <thead className="text-xs whitespace-nowrap text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-3 text-left font-medium">Business</th>
                <th className="px-4 py-3 text-left font-medium">Plan</th>
                <th className="px-4 py-3 text-left font-medium">AI replies</th>
                <th className="px-4 py-3 text-left font-medium">Ask</th>
                <th className="px-4 py-3 text-right font-medium">Credits</th>
                <th className="px-4 py-3 text-right font-medium">Listings</th>
                <th className="px-4 py-3 text-right font-medium">New leads</th>
                <th className="px-4 py-3 text-right font-medium">Team</th>
                <th className="px-5 py-3 text-left font-medium">Last sign-in</th>
              </tr>
            </thead>
            <tbody>
              {list.map((b) => {
                const look = PLAN_LOOK[b.plan] ?? { icon: "heart" as const, tone: "pink" as const };
                return (
                  <tr key={b.id} className={cx("border-b border-line last:border-0", nearLimit(b) && "bg-tile-peach/50")}>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-3">
                        <Avatar name={b.name} url={null} className="size-9 shrink-0 bg-grape-100 text-xs text-grape-700" />
                        <span className="min-w-0">
                          <Link href={`/admin/accounts?q=${encodeURIComponent(b.name)}`} className="font-bold text-ink hover:underline">
                            {b.name}
                          </Link>
                          {b.verified || b.restricted ? (
                            <span className="mt-1 flex flex-wrap gap-1">
                              {b.verified ? <Badge tone="brand">Verified</Badge> : null}
                              {b.restricted ? <Badge tone="hot">Restricted</Badge> : null}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <Icon3d name={look.icon} size={22} />
                        <span>
                          <span className="block font-semibold text-ink">{b.plan_name}</span>
                          <span className="block text-xs text-muted">{b.plan === "free" ? "No plan" : b.paying ? "Paid" : "Given"}</span>
                        </span>
                      </span>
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
                    <td className="px-5 py-3 whitespace-nowrap text-muted">{ago(b.last_sign_in, now)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid place-items-center px-5 py-10 text-center">
          <div>
            <Icon3d name="houses" size={56} className="mx-auto" />
            <p className="mt-2 font-bold text-ink">No businesses yet</p>
          </div>
        </div>
      )}
    </Panel>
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
          <div className="pp-grow h-1.5 rounded-full" style={{ width: `${Math.min(100, s * 100)}%`, background: s >= 0.8 ? COLORS.b : COLORS.a }} />
        </div>
      ) : null}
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
