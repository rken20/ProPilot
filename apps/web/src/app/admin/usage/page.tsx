import { Card, Field, Input } from "@/components/ui";
import { ApiAlert } from "@/components/api-alert";
import { SubmitButton } from "@/components/submit-button";
import { loadAiBudget, usageBy } from "@/lib/api-budget";
import { FREE_EMAILS_A_MONTH, USD_TO_PHP, php, sumUsd, totalsByKey, type UsageTotal } from "@/lib/api-prices";
import { requireSuperAdmin } from "@/lib/superadmin";
import { AdminTabs } from "../admin-tabs";
import { saveBalance } from "./actions";

export const metadata = { title: "API usage · MyHomeSeller admin" };

const NOTICES: Record<string, string> = {
  saved: "Balance saved. The app now counts down from it.",
  "bad-amount": "Enter the amounts in US dollars, like 25 or 25.50.",
  failed: "That didn't save. Please try again.",
};

const FEATURE: Record<string, string> = {
  reply: "AI chat replies",
  ask: "Ask MyHomeSeller",
  qualifier: "Lead scoring",
  writing: "Listing descriptions and captions",
  reply_helper: "Reply helper",
  follow_up: "Follow-up drafts",
  video_plan: "Video ad plans",
  price_check: "Price comparisons",
  post_import: "Reading pasted posts",
};

const NOBODY = "00000000-0000-0000-0000-000000000000";
const int = (n: number) => Math.round(n).toLocaleString("en-PH");
const pesos = (usd: number) => `₱${php(usd).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usd = (n: number) => `$${n.toFixed(2)}`;
const manilaDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
const lastDays = (n: number) => Array.from({ length: n }, (_, i) => manilaDay(new Date(Date.now() - i * 86_400_000)));
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00+08:00`).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", weekday: "short", day: "numeric", month: "short" });

/** MyHomeSeller super admins only: what the AI and email services have been used for, what it cost, and how much credit is left. */
export default async function AdminUsagePage({ searchParams }: PageProps<"/admin/usage">) {
  const { admin } = await requireSuperAdmin();
  const params = await searchParams;
  const notice = typeof params.notice === "string" ? NOTICES[params.notice] : undefined;

  // The last 14 Manila days, newest first.
  const last14 = lastDays(14);
  const today = last14[0]!;
  const monthStart = `${today.slice(0, 8)}01`;
  const twoWeeksAgo = last14.at(-1)!;
  const [budget, todayRows, monthByFeature, monthByBusiness, days, first] = await Promise.all([
    loadAiBudget(admin),
    usageBy(admin, today, today, "all"),
    usageBy(admin, monthStart, today, "feature"),
    usageBy(admin, monthStart, today, "business"),
    usageBy(admin, twoWeeksAgo, today, "day"),
    admin.from("api_usage").select("day").order("day").limit(1).maybeSingle(),
  ]);

  const features = totalsByKey(monthByFeature).sort((a, b) => b.usd - a.usd);
  const businesses = totalsByKey(monthByBusiness).sort((a, b) => b.usd - a.usd).slice(0, 15);
  const byDay = new Map(totalsByKey(days).map((t) => [t.key, t]));
  const monthUsd = sumUsd(features);
  const todayUsd = sumUsd(totalsByKey(todayRows));
  const monthCalls = features.reduce((n, f) => n + f.calls, 0);
  const monthErrors = features.reduce((n, f) => n + f.errors, 0);
  const unpriced = features.some((f) => f.unpriced);
  const emails = totalsByKey(monthByFeature, "resend").reduce((n, t) => n + t.calls - t.errors, 0);
  const emailErrors = totalsByKey(monthByFeature, "resend").reduce((n, t) => n + t.errors, 0);

  const ids = businesses.map((b) => b.key).filter((k) => k !== NOBODY);
  const { data: names } = ids.length ? await admin.from("businesses").select("id, name").in("id", ids) : { data: [] as { id: string; name: string }[] };
  const nameOf = new Map((names ?? []).map((b) => [b.id as string, b.name as string]));

  // Days nothing ran are shown as zero.
  const peak = Math.max(0.0001, ...last14.map((d) => byDay.get(d)?.usd ?? 0));
  const left = budget.left;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <AdminTabs current="/admin/usage" />
      <h1 className="text-2xl font-extrabold tracking-tight">API usage</h1>
      <p className="mt-1 mb-5 text-sm text-muted">
        What the AI and email services were used for, and an estimate of the cost. The app counts every call it makes{first.data?.day ? `, starting ${dayLabel(first.data.day as string)}` : ""}.
      </p>
      {notice ? <p role="status" className="mb-5 rounded-xl bg-tile-mint px-4 py-3 text-sm text-ink">{notice}</p> : null}
      <ApiAlert budget={budget} link={false} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="AI credit left (estimate)" value={left ? usd(left.leftUsd) : "Not set"} note={left ? `About ${pesos(left.leftUsd)}. ${usd(left.spentSinceUsd)} used since you entered ${usd(budget.budget.balanceUsd ?? 0)}.` : "Enter your balance below to start the countdown."} />
        <Stat label="AI cost today" value={pesos(todayUsd)} note={usd(todayUsd)} />
        <Stat label="AI cost this month" value={pesos(monthUsd)} note={`${usd(monthUsd)} · ${int(monthCalls)} calls${monthErrors ? ` · ${int(monthErrors)} failed` : ""}`} />
      </div>

      <Card className="mt-6">
        <h2 className="text-base font-bold">Your Anthropic balance</h2>
        <p className="mt-1 text-sm text-muted">
          The app can&apos;t read your balance, so type the number shown in the Anthropic Console under Billing each time you add credit. The app then takes off what it uses and warns you when it runs low.
        </p>
        <form action={saveBalance} className="mt-4 flex flex-wrap items-end gap-4">
          <div className="w-44">
            <Field label="Balance now (US$)" htmlFor="balance">
              <Input id="balance" name="balance" inputMode="decimal" placeholder="25.00" required defaultValue={left ? left.leftUsd.toFixed(2) : ""} />
            </Field>
          </div>
          <div className="w-44">
            <Field label="Warn me below (US$)" htmlFor="lowAt">
              <Input id="lowAt" name="lowAt" inputMode="decimal" defaultValue={budget.budget.lowAtUsd.toFixed(2)} />
            </Field>
          </div>
          <SubmitButton pendingText="Saving…">Save balance</SubmitButton>
        </form>
      </Card>

      <section className="mt-8" aria-labelledby="feature-title">
        <h2 id="feature-title" className="text-lg font-extrabold tracking-tight">This month, by feature</h2>
        <UsageTable rows={features} label={(k) => FEATURE[k] ?? k} first="Feature" empty="No AI calls counted this month yet." total={monthUsd} />
      </section>

      <section className="mt-8" aria-labelledby="business-title">
        <h2 id="business-title" className="text-lg font-extrabold tracking-tight">This month, by account</h2>
        <UsageTable rows={businesses} label={(k) => (k === NOBODY ? "No single account" : (nameOf.get(k) ?? "Deleted account"))} first="Account" empty="No AI calls counted this month yet." total={monthUsd} />
      </section>

      <section className="mt-8" aria-labelledby="days-title">
        <h2 id="days-title" className="text-lg font-extrabold tracking-tight">The last 14 days</h2>
        <div className="relative mt-3 overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Day</th>
                <th className="px-4 py-2.5 text-right font-semibold">Calls</th>
                <th className="px-4 py-2.5 text-right font-semibold">Cost</th>
                <th className="w-2/5 px-4 py-2.5 font-semibold"><span className="sr-only">Compared with the busiest day</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {last14.map((d) => {
                const t = byDay.get(d);
                return (
                  <tr key={d}>
                    <td className="px-4 py-2 whitespace-nowrap">{dayLabel(d)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{int(t?.calls ?? 0)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{pesos(t?.usd ?? 0)}</td>
                    <td className="px-4 py-2">
                      <div className="h-2 rounded-full bg-grape-600" style={{ width: `${Math.round(((t?.usd ?? 0) / peak) * 100)}%`, minWidth: t?.usd ? 4 : 0 }} aria-hidden />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8" aria-labelledby="email-title">
        <h2 id="email-title" className="text-lg font-extrabold tracking-tight">Emails this month</h2>
        <Card className="mt-3">
          <p className="text-2xl font-extrabold tracking-tight tabular-nums">
            {int(emails)} <span className="text-sm font-medium text-muted">of {int(FREE_EMAILS_A_MONTH)} free with Resend</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {emails >= FREE_EMAILS_A_MONTH * 0.8 ? "Close to the free limit: past it, Resend needs a paid plan." : "Within the free allowance."}
            {emailErrors ? ` ${int(emailErrors)} could not be sent.` : ""} Emails sent through Gmail or another mail server aren&apos;t counted here.
          </p>
        </Card>
      </section>

      <p className="mt-8 text-xs leading-relaxed text-muted">
        Costs are estimates at list prices: Claude Haiku 5.5 at $0.10 per million tokens in and $0.50 out (cached reads $0.01, cache writes $0.125) and $10 per 1,000 web searches, at ₱{USD_TO_PHP} to the dollar.
        {unpriced ? " Some calls used a model whose price isn't known here; their tokens are counted but not their cost." : ""} The Anthropic Console is the record of what you were actually charged.
      </p>
    </main>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Card>
      <p className="text-xs font-semibold text-ink/70">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </Card>
  );
}

function UsageTable({ rows, label, first, empty, total }: { rows: UsageTotal[]; label: (key: string) => string; first: string; empty: string; total: number }) {
  if (!rows.length) return <p className="mt-2 text-sm text-muted">{empty}</p>;
  return (
    <div className="relative mt-3 overflow-x-auto rounded-2xl border border-line bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="text-xs text-muted">
          <tr>
            <th className="px-4 py-2.5 font-semibold">{first}</th>
            <th className="px-4 py-2.5 text-right font-semibold">Calls</th>
            <th className="px-4 py-2.5 text-right font-semibold">Tokens in</th>
            <th className="px-4 py-2.5 text-right font-semibold">Tokens out</th>
            <th className="px-4 py-2.5 text-right font-semibold">Web searches</th>
            <th className="px-4 py-2.5 text-right font-semibold">Cost</th>
            <th className="px-4 py-2.5 text-right font-semibold">Share</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="px-4 py-2.5 font-medium">
                {label(r.key)}
                {r.errors ? <span className="block text-xs font-normal text-muted">{int(r.errors)} failed</span> : null}
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">{int(r.calls)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{int(r.tokensIn)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{int(r.tokensOut)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{int(r.searches)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{pesos(r.usd)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{total > 0 ? `${Math.round((r.usd / total) * 100)}%` : "0%"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
