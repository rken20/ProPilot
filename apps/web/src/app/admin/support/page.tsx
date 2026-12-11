import { Badge, Card, Input, Textarea, buttonClass, cx } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import type { HealthFlag } from "@/lib/account-health";
import { checkAccount, type AccountCheck } from "@/lib/support";
import { categoryLabel } from "@/lib/support-rules";
import { requireSuperAdmin } from "@/lib/superadmin";
import { AdminTabs } from "../admin-tabs";
import { reopenRequest, resolveError, resolveRequest } from "./actions";

export const metadata = { title: "Support · MyHomeSeller admin" };

const NOTICES: Record<string, string> = {
  resolved: "Marked as resolved.",
  reopened: "Back in the open list.",
  "error-resolved": "Error marked as dealt with.",
  failed: "That didn't work. Please try again.",
};

type Request = {
  id: string;
  ref: string;
  created_at: string;
  user_id: string | null;
  business_id: string | null;
  category: string;
  message: string;
  page: string | null;
  error_ref: string | null;
  status: string;
  admin_note: string | null;
  resolved_at: string | null;
};
type AppError = {
  id: string;
  ref: string;
  created_at: string;
  last_seen_at: string;
  times: number;
  source: string;
  message: string;
  path: string | null;
  route: string | null;
  user_id: string | null;
  business_id: string | null;
};

const SOURCE: Record<string, string> = { server: "Server", client: "Browser", ai: "AI service", email: "Email" };
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const when = (iso: string) => new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
// Letters, digits, spaces and a few marks only: the search text goes into a filter.
const clean = (q: string) => q.replace(/[^\p{L}\p{N} @._#-]/gu, "").trim().slice(0, 60);
/** A reference from an error screen or a report: MH-7A2F9C, SR-5D21A8, or #1721646230. */
const isReference = (q: string) => /^(MH|SR)-[0-9A-F]{6}$/i.test(q) || /^#?\d{6,20}$/.test(q);

/** MyHomeSeller super admins only: problems people reported, errors the app recorded, and a health check for any account. */
export default async function AdminSupportPage({ searchParams }: PageProps<"/admin/support">) {
  const { admin } = await requireSuperAdmin();
  const params = await searchParams;
  const notice = typeof params.notice === "string" ? NOTICES[params.notice] : undefined;
  const q = clean(typeof params.q === "string" ? params.q : "");
  const since = daysAgo(14);

  const [{ data: openData }, { data: doneData }, { data: errorData }] = await Promise.all([
    admin.from("support_requests").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(100),
    admin.from("support_requests").select("*").eq("status", "resolved").order("resolved_at", { ascending: false }).limit(10),
    admin.from("app_errors").select("*").is("resolved_at", null).gte("last_seen_at", since).order("last_seen_at", { ascending: false }).limit(100),
  ]);
  const open = (openData ?? []) as Request[];
  const done = (doneData ?? []) as Request[];
  let errors = (errorData ?? []) as AppError[];

  // The search: an error or request reference, or part of a business's name or a person's email.
  let found: { id: string; name: string }[] = [];
  if (q) {
    const upper = q.toUpperCase();
    if (isReference(q)) {
      // "#1721646230" is what a signed-out person sees: the server's own id for the error.
      const digest = q.replace(/^#/, "");
      if (upper.startsWith("MH-") || /^\d+$/.test(digest)) {
        const { data } = await (upper.startsWith("MH-") ? admin.from("app_errors").select("*").eq("ref", upper) : admin.from("app_errors").select("*").eq("digest", digest)).limit(5);
        errors = (data ?? []) as AppError[];
      }
    } else {
      const [{ data: byName }, { data: people }] = await Promise.all([
        admin.from("businesses").select("id, name").ilike("name", `%${q}%`).limit(5),
        admin.from("profiles").select("id").ilike("email", `%${q}%`).limit(5),
      ]);
      const ids = (people ?? []).map((p) => p.id as string);
      const { data: theirs } = ids.length ? await admin.from("business_members").select("businesses(id, name)").in("user_id", ids).eq("status", "active").limit(10) : { data: [] };
      const fromPeople = (theirs ?? []).flatMap((m) => (Array.isArray(m.businesses) ? m.businesses : m.businesses ? [m.businesses] : [])) as { id: string; name: string }[];
      found = [...new Map([...(byName ?? []), ...fromPeople].map((b) => [b.id as string, { id: b.id as string, name: b.name as string }])).values()].slice(0, 5);
    }
  }

  // Names for the accounts and people on this page, and a health check for each business with an open request or looked up.
  const businessIds = [...new Set([...open, ...done, ...errors].map((r) => r.business_id).filter((x): x is string => !!x))];
  const userIds = [...new Set([...open, ...done, ...errors].map((r) => r.user_id).filter((x): x is string => !!x))];
  const checkIds = [...new Set([...found.map((f) => f.id), ...open.map((r) => r.business_id).filter((x): x is string => !!x)])].slice(0, 12);
  const [{ data: bizRows }, { data: userRows }, checks] = await Promise.all([
    businessIds.length ? admin.from("businesses").select("id, name").in("id", businessIds) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    userIds.length ? admin.from("profiles").select("id, full_name, email").in("id", userIds) : Promise.resolve({ data: [] as { id: string; full_name: string | null; email: string | null }[] }),
    Promise.all(checkIds.map((id) => checkAccount(admin, id))),
  ]);
  const bizName = new Map((bizRows ?? []).map((b) => [b.id as string, b.name as string]));
  const person = new Map((userRows ?? []).map((u) => [u.id as string, `${(u.full_name as string | null) || "No name"} (${(u.email as string | null) ?? "no email"})`]));
  const health = new Map(checks.filter((c): c is AccountCheck => c !== null).map((c) => [c.businessId, c]));

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <AdminTabs current="/admin/support" />
      <h1 className="text-2xl font-extrabold tracking-tight">Support</h1>
      <p className="mt-1 text-sm text-muted">Problems people reported, errors the app recorded in the last 14 days, and a health check for any account.</p>
      {notice ? <p role="status" className="mt-4 rounded-xl bg-tile-mint px-4 py-3 text-sm text-ink">{notice}</p> : null}

      <form className="mt-5 flex flex-wrap gap-2" action="/admin/support">
        <label htmlFor="q" className="sr-only">Find an account or a reference</label>
        <Input id="q" name="q" defaultValue={q} placeholder="Business name, email, or a reference like MH-7A2F9C or #1721646230" className="min-w-0 flex-1 basis-64" />
        <button className={buttonClass("primary")}>Find</button>
      </form>

      {q && !isReference(q) ? (
        <section className="mt-6" aria-labelledby="found-title">
          <h2 id="found-title" className="text-lg font-extrabold tracking-tight">Account check</h2>
          {found.length ? (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {found.map((f) => {
                const c = health.get(f.id);
                return c ? <HealthCard key={f.id} check={c} /> : null;
              })}
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">No business or person matches &quot;{q}&quot;.</p>
          )}
        </section>
      ) : null}

      <section className="mt-8" aria-labelledby="open-title">
        <h2 id="open-title" className="text-lg font-extrabold tracking-tight">Open requests ({open.length})</h2>
        {open.length ? (
          <ul className="mt-3 space-y-4">
            {open.map((r) => {
              const check = r.business_id ? health.get(r.business_id) : undefined;
              return (
                <li key={r.id}>
                  <Card>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold tabular-nums">{r.ref}</span>
                      <Badge tone="brand">{categoryLabel(r.category)}</Badge>
                      <span className="text-xs text-muted">{when(r.created_at)}</span>
                    </div>
                    <p className="mt-2 text-sm whitespace-pre-wrap text-ink/90">{r.message}</p>
                    <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                      <Fact label="From" value={r.user_id ? (person.get(r.user_id) ?? "Unknown") : "Account deleted"} />
                      <Fact label="Business" value={r.business_id ? (bizName.get(r.business_id) ?? "Unknown") : "None"} />
                      <Fact label="Page" value={r.page ?? "Not given"} />
                      <Fact label="Error reference" value={r.error_ref ?? "None"} />
                    </dl>
                    {check ? <Flags flags={check.flags} title={`Account check: ${check.name}, ${check.plan} plan`} /> : null}
                    <form action={resolveRequest.bind(null, r.id)} className="mt-4 space-y-2">
                      <label htmlFor={`note-${r.id}`} className="text-xs font-semibold text-ink/70">Your note (only admins see it)</label>
                      <Textarea id={`note-${r.id}`} name="note" rows={2} maxLength={2000} placeholder="What you found and what you did" />
                      <SubmitButton pendingText="Saving…">Mark as resolved</SubmitButton>
                    </form>
                  </Card>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">No open requests.</p>
        )}
      </section>

      <section className="mt-8" aria-labelledby="errors-title">
        <h2 id="errors-title" className="text-lg font-extrabold tracking-tight">Errors ({errors.length})</h2>
        {errors.length ? (
          <div className="relative mt-3 overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Reference</th>
                  <th className="px-4 py-2.5 font-semibold">What happened</th>
                  <th className="px-4 py-2.5 font-semibold">Where</th>
                  <th className="px-4 py-2.5 font-semibold">Who</th>
                  <th className="px-4 py-2.5 font-semibold">Last seen</th>
                  <th className="px-4 py-2.5"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line align-top">
                {errors.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap tabular-nums">{e.ref}</td>
                    <td className="max-w-[18rem] px-4 py-3">
                      <span className="text-xs font-semibold text-ink/70">{SOURCE[e.source] ?? e.source}</span>
                      <p className="break-words text-ink/90">{e.message}</p>
                    </td>
                    <td className="max-w-[12rem] px-4 py-3 break-words text-ink/80">{e.path ?? e.route ?? "Not known"}</td>
                    <td className="max-w-[12rem] px-4 py-3 break-words text-ink/80">
                      {e.business_id ? (bizName.get(e.business_id) ?? "Unknown business") : "Not signed in"}
                      {e.user_id ? <span className="block text-xs text-muted">{person.get(e.user_id) ?? ""}</span> : null}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-ink/80 tabular-nums">
                      {when(e.last_seen_at)}
                      {e.times > 1 ? <span className="block text-xs text-muted">{e.times} times</span> : null}
                    </td>
                    <td className="px-4 py-3">
                      <form action={resolveError.bind(null, e.id)}>
                        <button className="text-sm font-semibold text-grape-700 hover:underline">Done</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">{q ? "No error has that reference." : "No errors recorded in the last 14 days."}</p>
        )}
      </section>

      {done.length ? (
        <section className="mt-8" aria-labelledby="done-title">
          <h2 id="done-title" className="text-lg font-extrabold tracking-tight">Recently resolved</h2>
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
            {done.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1 basis-64">
                  <p>
                    <span className="font-bold tabular-nums">{r.ref}</span> <span className="text-muted">· {categoryLabel(r.category)} · {r.business_id ? (bizName.get(r.business_id) ?? "Unknown") : "No business"}</span>
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-ink/80">{r.message}</p>
                  {r.admin_note ? <p className="mt-1 text-xs text-ink/70">Note: {r.admin_note}</p> : null}
                </div>
                <form action={reopenRequest.bind(null, r.id)}>
                  <button className="text-sm font-semibold text-grape-700 hover:underline">Reopen</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-muted">{label}:</dt>
      <dd className="min-w-0 break-words text-ink/90">{value}</dd>
    </div>
  );
}

const FLAG_STYLE: Record<HealthFlag["level"], string> = { problem: "bg-red-600", warning: "bg-amber-500", ok: "bg-emerald-600" };
const FLAG_WORD: Record<HealthFlag["level"], string> = { problem: "Problem", warning: "Check", ok: "OK" };

function Flags({ flags, title }: { flags: HealthFlag[]; title: string }) {
  return (
    <div className="mt-4 rounded-xl bg-grape-50/70 p-3">
      <p className="text-xs font-bold text-ink/80">{title}</p>
      <ul className="mt-2 space-y-1.5 text-sm">
        {flags.map((f) => (
          <li key={f.text} className="flex items-start gap-2">
            <span className={cx("mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold text-white", FLAG_STYLE[f.level])}>{FLAG_WORD[f.level]}</span>
            <span className="text-ink/90">{f.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HealthCard({ check }: { check: AccountCheck }) {
  return (
    <Card>
      <p className="font-bold">{check.name}</p>
      <p className="text-xs text-muted">{check.plan} plan</p>
      <Flags flags={check.flags} title="Account check" />
    </Card>
  );
}
