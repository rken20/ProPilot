import { Alert, Badge, Card, EmptyState, Label, PageHeader, Textarea, buttonClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { CAPACITY_LABEL, isCapacity } from "@/lib/seller-trust";
import { requireSuperAdmin } from "@/lib/superadmin";
import { DOC_LABEL, REQUIRED, REVIEW_DAYS, isDocKind } from "@/lib/verification-rules";
import { AdminTabs } from "../admin-tabs";
import { reviewVerification } from "./actions";

export const metadata = { title: "Verification · MyHomeSeller admin" };

const when = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const NOTICES: Record<string, { tone: "success" | "error"; text: string }> = {
  approved: { tone: "success", text: "Marked as a verified seller. Their documents are deleted and the owner was emailed." },
  rejected: { tone: "success", text: "Not verified. The seller can read your reason, their documents are deleted and the owner was emailed." },
  "files-left": { tone: "error", text: "The decision is saved, but the documents couldn't be deleted yet. The daily clean-up will try again." },
  "need-note": { tone: "error", text: "Write what you checked before marking the seller verified." },
  "need-reason": { tone: "error", text: "Write why, so the seller knows what to send." },
  failed: { tone: "error", text: "That request is no longer waiting for a review, or something went wrong. Reload and try again." },
};

/** What to look for, by how the seller sells. */
const CHECK: Record<string, string> = {
  owner: "The name on the ID matches the name on the title or tax declaration, and the photo matches. The property should be one they list.",
  broker: "The PRC ID is a real estate broker's, still valid, and the number checks out on PRC's online licence verification.",
  agent: "The PRC ID is a real estate salesperson's or broker's, still valid, and they named their broker.",
  developer: "The License to Sell names this company and the project, and the SEC or DTI registration matches the company name.",
};
const DEFAULT_NOTE: Record<string, string> = {
  owner: "Government ID and title or tax declaration checked, names match",
  broker: "PRC broker ID checked, valid, number verified",
  agent: "PRC ID checked, valid, broker named",
  developer: "License to Sell and SEC/DTI registration checked, company name matches",
};

type Pending = {
  id: string;
  business_id: string;
  capacity: string;
  broker_name: string | null;
  files: { kind: string; mime: string; size: number }[] | null;
  submitted_at: string;
  businesses: { name: string; created_by: string } | null;
};
type Decided = {
  id: string;
  status: string;
  capacity: string;
  reviewed_at: string | null;
  reject_reason: string | null;
  submitted_at: string | null;
  businesses: { name: string } | null;
};

const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);
const capacityLabel = (c: string) => (isCapacity(c) ? CAPACITY_LABEL[c] : c);

/** MyHomeSeller super admins only: sellers' requirements to check, then verified or not. */
export default async function AdminVerificationPage({ searchParams }: PageProps<"/admin/verification">) {
  const { admin } = await requireSuperAdmin();
  const params = await searchParams;
  const notice = typeof params.notice === "string" ? NOTICES[params.notice] : undefined;

  const [{ data: pending, error }, { data: decided }] = await Promise.all([
    admin
      .from("verification_requests")
      .select("id, business_id, capacity, broker_name, files, submitted_at, businesses(name, created_by)")
      .eq("status", "pending")
      .order("submitted_at", { ascending: true })
      .limit(100),
    admin
      .from("verification_requests")
      .select("id, status, capacity, reviewed_at, reject_reason, submitted_at, businesses(name)")
      .in("status", ["approved", "rejected", "expired", "withdrawn"])
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (error) console.error("[admin] verification list failed:", error.message);
  const rows = ((pending ?? []) as unknown as Pending[]).map((r) => ({ ...r, businesses: one(r.businesses) }));

  // Who sent each one: the business's owner, by name and email, so the admin can check names match.
  const ownerIds = [...new Set(rows.map((r) => r.businesses?.created_by).filter((v): v is string => !!v))];
  const { data: owners } = ownerIds.length
    ? await admin.from("profiles").select("id, full_name, email").in("id", ownerIds)
    : { data: [] as { id: string; full_name: string | null; email: string | null }[] };
  const ownerOf = new Map((owners ?? []).map((o) => [o.id as string, o as { full_name: string | null; email: string | null }]));
  const now = new Date().getTime();

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <AdminTabs current="/admin/verification" />
      <PageHeader
        title="Seller verification"
        icon3d="handshake"
        tone="mint"
        description={`Sellers' requirements, oldest first. Each document opens for one minute and every opening is logged. Documents are deleted as soon as you decide, or after ${REVIEW_DAYS} days.`}
      />
      {notice ? (
        <div className="mb-5">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      ) : null}

      {rows.length ? (
        <ul className="space-y-4">
          {rows.map((r) => {
            const owner = r.businesses ? ownerOf.get(r.businesses.created_by) : undefined;
            const waited = Math.floor((now - new Date(r.submitted_at).getTime()) / 86_400_000);
            const left = REVIEW_DAYS - waited;
            const kinds = (r.files ?? []).map((f) => f.kind).filter(isDocKind);
            const expected = isCapacity(r.capacity) ? REQUIRED[r.capacity] : [];
            return (
              <li key={r.id}>
                <Card className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-ink">{r.businesses?.name ?? "Unknown business"}</h2>
                      <p className="mt-0.5 text-sm text-ink">{capacityLabel(r.capacity)}</p>
                      {r.broker_name ? <p className="text-sm text-muted">Works under: {r.broker_name}</p> : null}
                      <p className="mt-1 text-sm text-muted">
                        {owner?.full_name ?? "No name"}
                        {owner?.email ? ` · ${owner.email}` : ""}
                      </p>
                    </div>
                    <div className="text-right text-xs text-muted">
                      <p>Sent {when.format(new Date(r.submitted_at))}</p>
                      {left <= 7 ? (
                        <span className="mt-1 inline-block">
                          <Badge tone="hot">Deleted in {Math.max(0, left)} days</Badge>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {kinds.map((k) => (
                      <a
                        key={k}
                        href={`/admin/verification/${r.id}/${k}`}
                        target="_blank"
                        rel="noreferrer noopener"
                        className={buttonClass("secondary", "px-4 py-2")}
                      >
                        Open {DOC_LABEL[k].name[0]}
                      </a>
                    ))}
                    {expected.length !== kinds.length ? <Badge tone="hot">Documents missing</Badge> : null}
                  </div>
                  {isCapacity(r.capacity) ? <p className="mt-3 text-sm text-muted">Check: {CHECK[r.capacity]}</p> : null}

                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <form action={reviewVerification.bind(null, r.id, true)} className="space-y-2 rounded-2xl bg-tile-mint/60 p-4">
                      <Label htmlFor={`note-${r.id}`}>What you checked (kept, only admins see it)</Label>
                      <Textarea id={`note-${r.id}`} name="note" required maxLength={500} rows={2} defaultValue={DEFAULT_NOTE[r.capacity] ?? ""} />
                      <p className="text-xs text-muted">Don&apos;t type ID or title numbers here.</p>
                      <SubmitButton pendingText="Saving…">Mark Verified</SubmitButton>
                    </form>
                    <form action={reviewVerification.bind(null, r.id, false)} className="space-y-2 rounded-2xl bg-grape-50/60 p-4">
                      <Label htmlFor={`reason-${r.id}`}>Why not (the seller reads this)</Label>
                      <Textarea
                        id={`reason-${r.id}`}
                        name="reason"
                        required
                        maxLength={300}
                        rows={2}
                        placeholder="The ID photo is blurry. Please send a clear photo of the front."
                      />
                      <SubmitButton variant="danger" pendingText="Saving…">
                        Not Verified
                      </SubmitButton>
                    </form>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon="handshake" tone="mint" title="Nothing to review">
          When a seller sends their requirements, they show up here and you get an email.
        </EmptyState>
      )}

      {decided?.length ? (
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-bold text-ink">Decided lately</h2>
          <Card className="divide-y divide-line p-0">
            {(decided as unknown as Decided[]).map((d) => {
              const b = one(d.businesses);
              return (
                <div key={d.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm">
                  <span>
                    <span className="font-semibold text-ink">{b?.name ?? "Deleted business"}</span>{" "}
                    <span className="text-muted">· {capacityLabel(d.capacity)}</span>
                    {d.reject_reason ? <span className="block text-xs text-muted">{d.reject_reason}</span> : null}
                  </span>
                  <span className="flex items-center gap-2 text-xs text-muted">
                    {d.reviewed_at ? when.format(new Date(d.reviewed_at)) : d.submitted_at ? when.format(new Date(d.submitted_at)) : ""}
                    <Badge tone={d.status === "approved" ? "brand" : d.status === "rejected" ? "hot" : "neutral"}>
                      {{ approved: "Verified", rejected: "Not verified", expired: "Expired", withdrawn: "Taken back" }[d.status] ?? d.status}
                    </Badge>
                  </span>
                </div>
              );
            })}
          </Card>
        </section>
      ) : null}
    </main>
  );
}
