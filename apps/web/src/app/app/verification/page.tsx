import { redirect } from "next/navigation";
import { can } from "@propilot/shared";
import { Alert, PageHeader, Panel } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { requireBusiness } from "@/lib/auth";
import { sayIn } from "@/lib/lang";
import { appLang } from "@/lib/lang-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CAPACITY_LABEL, isCapacity } from "@/lib/seller-trust";
import { DOC_LABEL, REVIEW_DAYS, isDocKind, type RequestStatus } from "@/lib/verification-rules";
import { sendVerification, startVerification, withdrawVerification } from "./actions";
import { VerifyForm } from "./verify-form";

export const metadata = { title: "Get verified · MyHomeSeller" };

const day = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" });

type Req = {
  id: string;
  capacity: string;
  status: RequestStatus;
  files: { kind: string }[] | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  reject_reason: string | null;
};

/** The seller sends their requirements; MyHomeSeller checks them and marks the seller verified. */
export default async function VerificationPage() {
  const lang = await appLang();
  const say = sayIn(lang);
  const biz = await requireBusiness();
  if (!can(biz.role, "business.update")) redirect("/app");
  const supabase = await createClient();
  const admin = createAdminClient();
  const [{ data: latest }, verified] = await Promise.all([
    supabase
      .from("verification_requests")
      .select("id, capacity, status, files, submitted_at, reviewed_at, reject_reason")
      .eq("business_id", biz.businessId)
      .neq("status", "uploading")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      ? admin.from("seller_verifications").select("verified_at").eq("business_id", biz.businessId).maybeSingle().then((r) => r.data)
      : Promise.resolve(null),
  ]);
  const req = latest as Req | null;
  const pending = req?.status === "pending" ? req : null;

  return (
    <main className="mx-auto w-full max-w-3xl">
      <PageHeader
        title={say("Get verified", "Magpa-verify")}
        icon3d="handshake"
        tone="mint"
        description={say(
          "Send your requirements and MyHomeSeller checks them. Verified sellers get a Verified seller mark on every listing, so buyers know you're real.",
          "I-send ang requirements mo at iche-check ito ng MyHomeSeller. May Verified seller mark sa bawat listing ang verified sellers, para alam ng buyers na totoo ka.",
        )}
      />

      {verified ? (
        <Alert tone="success">
          {say(
            `You're a verified seller since ${day.format(new Date(verified.verified_at as string))}. Your listings show the Verified seller mark.`,
            `Verified seller ka na mula ${day.format(new Date(verified.verified_at as string))}. May Verified seller mark na ang mga listing mo.`,
          )}
        </Alert>
      ) : pending ? (
        <Panel title={say("Waiting for review", "Naghihintay ng review")} icon3d="eyes">
          <p className="text-sm text-ink">
            {say(
              `Sent ${day.format(new Date(pending.submitted_at!))} as: ${isCapacity(pending.capacity) ? CAPACITY_LABEL[pending.capacity] : pending.capacity}.`,
              `Na-send noong ${day.format(new Date(pending.submitted_at!))} bilang: ${isCapacity(pending.capacity) ? CAPACITY_LABEL[pending.capacity] : pending.capacity}.`,
            )}
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink">
            {(pending.files ?? []).map((f) => (
              <li key={f.kind}>{isDocKind(f.kind) ? say(...DOC_LABEL[f.kind].name) : f.kind}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">
            {say(
              `We'll email you once it's checked. Your documents are deleted as soon as we decide, or after ${REVIEW_DAYS} days.`,
              `Ie-email ka namin kapag na-check na. Buburahin ang documents mo pagkapasya namin, o pagkalipas ng ${REVIEW_DAYS} araw.`,
            )}
          </p>
          <form action={withdrawVerification.bind(null, pending.id)} className="mt-4">
            <SubmitButton variant="secondary" pendingText={say("Taking it back…", "Binabawi…")}>
              {say("Take Back and Delete My Documents", "Bawiin at Burahin ang Documents Ko")}
            </SubmitButton>
          </form>
        </Panel>
      ) : (
        <div className="space-y-4">
          {req?.status === "rejected" ? (
            <Alert>
              <span className="font-semibold">{say("Not verified yet.", "Hindi pa verified.")}</span> {req.reject_reason}{" "}
              {say("Your documents were deleted. You can send new ones below.", "Nabura na ang documents mo. Pwede kang mag-send ulit sa ibaba.")}
            </Alert>
          ) : req?.status === "expired" ? (
            <Alert tone="info">
              {say(
                `We didn't get to your documents within ${REVIEW_DAYS} days, so they were deleted. Sorry about that. Please send them again.`,
                `Hindi namin na-check ang documents mo sa loob ng ${REVIEW_DAYS} araw, kaya nabura na ang mga ito. Pasensya na. Paki-send ulit.`,
              )}
            </Alert>
          ) : null}
          <Panel title={say("Send your requirements", "I-send ang requirements mo")} icon3d="clipboard">
            <VerifyForm start={startVerification} send={sendVerification} />
          </Panel>
        </div>
      )}
    </main>
  );
}
