import { appSay } from "@/lib/lang-server";
import { Badge, Card, IconTitle, PageHeader } from "@/components/ui";
import { LegalLinks } from "@/components/legal";
import { requireBusiness } from "@/lib/auth";
import { ERROR_REF, tidyPath } from "@/lib/error-log";
import { contactEmail } from "@/lib/legal";
import { categoryLabel } from "@/lib/support-rules";
import { createClient } from "@/lib/supabase/server";
import { SupportForm } from "./support-form";

export const metadata = { title: "Help and support · MyHomeSeller" };

type Mine = { ref: string; created_at: string; category: string; message: string; status: string; resolved_at: string | null };

/** Report a problem, and follow the reports you've sent. */
export default async function SupportPage({ searchParams }: PageProps<"/app/support">) {
  const say = await appSay();
  await requireBusiness();
  const sp = await searchParams;
  const ref = typeof sp.ref === "string" && ERROR_REF.test(sp.ref.toUpperCase()) ? sp.ref.toUpperCase() : "";
  const from = tidyPath(typeof sp.from === "string" ? sp.from : null) ?? "";
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_support_requests");
  const mine = (data ?? []) as Mine[];
  const email = contactEmail();
  const when = (iso: string) => new Date(iso).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" });

  return (
    <>
      <PageHeader
        icon3d="chat"
        tone="sky"
        title={say("Help and support", "Help at support")}
        description={say("Tell us when something isn't working. Your account and the page you were on are sent with the report, so you don't have to explain the technical part.", "Sabihan kami kapag may hindi gumagana. Kasama sa report ang account mo at ang page na binuksan mo, kaya hindi mo na kailangang ipaliwanag ang technical na parte.")}
      />
      <div className="grid max-w-4xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <IconTitle icon="megaphone" size={26} className="mb-4 text-base font-bold">
            {say("Report a problem", "Mag-report ng problema")}
          </IconTitle>
          <SupportForm page={from} errorRef={ref} />
          {email ? (
            <p className="mt-4 text-sm text-muted">
              {say("You can also email", "Pwede ring mag-email sa")}{" "}
              <a href={`mailto:${email}`} className="font-semibold text-grape-700 hover:underline">
                {email}
              </a>
              .
            </p>
          ) : null}
        </Card>
        <div className="space-y-6">
          <Card>
            <h2 className="text-base font-bold">{say("Your reports", "Mga report mo")}</h2>
            {mine.length ? (
              <ul className="mt-3 divide-y divide-line">
                {mine.map((r) => (
                  <li key={r.ref} className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold tabular-nums">{r.ref}</span>
                      <Badge tone={r.status === "resolved" ? "neutral" : "brand"}>{r.status === "resolved" ? say("Resolved", "Resolved") : say("Open", "Open")}</Badge>
                      <span className="text-xs text-muted">{when(r.created_at)}</span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-ink/70">{categoryLabel(r.category)}</p>
                    <p className="mt-1 line-clamp-3 text-sm text-ink/85">{r.message}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">{say("You haven't sent any reports.", "Wala ka pang na-send na report.")}</p>
            )}
          </Card>
          <Card>
            <h2 className="text-base font-bold">{say("Terms and policies", "Terms at policies")}</h2>
            <LegalLinks className="mt-3" />
          </Card>
        </div>
      </div>
    </>
  );
}
