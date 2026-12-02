"use server";

import { revalidatePath } from "next/cache";
import { can } from "@propilot/shared";
import { getOrigin, requireBusiness, requireUser } from "@/lib/auth";
import { emailSuperAdmins } from "@/lib/billing-email";
import { appSay } from "@/lib/lang-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isCapacity } from "@/lib/seller-trust";
import { VERIFY_BUCKET, deleteRequestFiles, uploadedFileOk, type StoredDoc } from "@/lib/verification";
import { DOC_LABEL, brokerName, checkPlan, docPath, type PlannedFile } from "@/lib/verification-rules";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StartResult = { requestId?: string; uploads?: { kind: string; path: string; token: string; mime: string }[]; bucket?: string; error?: string };

/**
 * Step one: the seller says what kind of seller they are and which files they
 * picked. The server checks the list, opens a request and hands back one-time
 * upload links. Nothing is sent for review yet.
 */
export async function startVerification(input: { capacity: string; broker?: string; files: PlannedFile[] }): Promise<StartResult> {
  const say = await appSay();
  const biz = await requireBusiness();
  if (!can(biz.role, "business.update"))
    return { error: say("Only the business owner or an admin can ask to be verified.", "Ang business owner o admin lang ang pwedeng mag-request ng verification.") };
  if (!isCapacity(input?.capacity)) return { error: say("Pick how you sell.", "Piliin kung paano ka nagbebenta.") };
  const files = Array.isArray(input.files) ? input.files.slice(0, 5) : [];
  const problem = checkPlan(input.capacity, files);
  if (problem) return { error: problem };
  const broker = input.capacity === "agent" ? brokerName(input.broker) : null;
  if (input.capacity === "agent" && !broker)
    return { error: say("Type the name of the broker you work under.", "I-type ang pangalan ng broker na pinagtatrabahuhan mo.") };

  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("consume_rate_limit", { p_bucket: "verify_start", p_limit: 5, p_window_seconds: 3600 });
  if (allowed !== true) return { error: say("Too many tries. Please wait a while and try again.", "Masyadong maraming try. Maghintay sandali at subukan ulit.") };

  const admin = createAdminClient();
  if (!admin) return { error: say("Verification isn't available right now.", "Hindi available ang verification ngayon.") };
  const { data: done } = await admin.from("seller_verifications").select("business_id").eq("business_id", biz.businessId).maybeSingle();
  if (done) return { error: say("You're already a verified seller.", "Verified seller ka na.") };

  // A send that never finished (the upload broke off) is cleared so the seller can try again.
  const { data: open } = await admin.from("verification_requests").select("id, status, files").eq("business_id", biz.businessId).in("status", ["uploading", "pending"]);
  if (open?.some((r) => r.status === "pending"))
    return { error: say("Your documents are already waiting for a review.", "Naghihintay na ng review ang mga documents mo.") };
  for (const r of open ?? []) {
    await deleteRequestFiles(admin, r as { id: string; files: StoredDoc[] });
    await admin.from("verification_requests").delete().eq("id", r.id).eq("status", "uploading");
  }

  const requestId = crypto.randomUUID();
  const stored: StoredDoc[] = files.map((f) => ({ kind: f.kind, mime: f.mime, size: f.size, path: docPath(biz.businessId, requestId, f.kind, f.mime) }));
  const { error } = await admin.from("verification_requests").insert({
    id: requestId,
    business_id: biz.businessId,
    capacity: input.capacity,
    broker_name: broker,
    files: stored,
    status: "uploading",
  });
  if (error) {
    console.error("[verification] start failed:", error.message);
    return { error: say("Couldn't start sending your documents. Please try again.", "Hindi nasimulan ang pag-send ng documents mo. Paki-try ulit.") };
  }

  const uploads: NonNullable<StartResult["uploads"]> = [];
  for (const doc of stored) {
    const { data, error: linkError } = await admin.storage.from(VERIFY_BUCKET).createSignedUploadUrl(doc.path, { upsert: true });
    if (linkError || !data) {
      console.error("[verification] upload link failed:", linkError?.message);
      return { error: say("Couldn't start sending your documents. Please try again.", "Hindi nasimulan ang pag-send ng documents mo. Paki-try ulit.") };
    }
    uploads.push({ kind: doc.kind, path: data.path, token: data.token, mime: doc.mime });
  }
  return { requestId, uploads, bucket: VERIFY_BUCKET };
}

/**
 * Step two, once every file is uploaded: check each one really is the photo or
 * PDF it claims to be, record the seller's consent, and send it for review.
 */
export async function sendVerification(requestId: string, consent: boolean): Promise<{ ok?: true; error?: string }> {
  const say = await appSay();
  const [biz, user] = await Promise.all([requireBusiness(), requireUser()]);
  if (!can(biz.role, "business.update")) return { error: say("Only the business owner or an admin can ask to be verified.", "Ang business owner o admin lang ang pwedeng mag-request ng verification.") };
  if (consent !== true) return { error: say("Tick the box to agree to the review.", "I-tick ang box para pumayag sa review.") };
  const admin = createAdminClient();
  if (!admin || !UUID.test(requestId)) return { error: say("Verification isn't available right now.", "Hindi available ang verification ngayon.") };
  const { data: req } = await admin
    .from("verification_requests")
    .select("id, files, capacity")
    .eq("id", requestId)
    .eq("business_id", biz.businessId)
    .eq("status", "uploading")
    .maybeSingle();
  if (!req) return { error: say("This send has timed out. Please pick your files again.", "Nag-time out ang pag-send. Paki-pili ulit ang files mo.") };

  const docs = (req.files ?? []) as StoredDoc[];
  for (const doc of docs) {
    if (!(await uploadedFileOk(admin, doc))) {
      await deleteRequestFiles(admin, { id: req.id, files: docs });
      await admin.from("verification_requests").delete().eq("id", req.id).eq("status", "uploading");
      const name = say(...DOC_LABEL[doc.kind].name);
      return {
        error: say(
          `We couldn't read your ${name}. Use a clear photo (JPG, PNG or WebP) or a PDF, then send again.`,
          `Hindi namin mabasa ang ${name} mo. Gumamit ng malinaw na photo (JPG, PNG o WebP) o PDF, tapos i-send ulit.`,
        ),
      };
    }
  }

  const now = new Date().toISOString();
  const { error } = await admin
    .from("verification_requests")
    .update({ status: "pending", consent_at: now, submitted_by: user.id, submitted_at: now })
    .eq("id", req.id)
    .eq("status", "uploading");
  if (error) {
    console.error("[verification] send failed:", error.message);
    return { error: say("Couldn't send your documents. Please try again.", "Hindi na-send ang documents mo. Paki-try ulit.") };
  }

  await emailSuperAdmins(
    admin,
    `Seller verification to review: ${biz.businessName}`,
    [
      ["Business", biz.businessName],
      ["Sells as", String(req.capacity)],
      ["Documents", docs.map((d) => DOC_LABEL[d.kind].name[0]).join(", ")],
    ],
    { label: "Review documents", url: `${await getOrigin()}/admin/verification` },
  );
  revalidatePath("/app/verification");
  revalidatePath("/admin/verification");
  return { ok: true };
}

/** The seller takes back a request still waiting for a review. Its documents are deleted at once. */
export async function withdrawVerification(requestId: string): Promise<void> {
  const biz = await requireBusiness();
  if (!can(biz.role, "business.update") || !UUID.test(requestId)) return;
  const admin = createAdminClient();
  if (!admin) return;
  const { data: req } = await admin
    .from("verification_requests")
    .update({ status: "withdrawn" })
    .eq("id", requestId)
    .eq("business_id", biz.businessId)
    .eq("status", "pending")
    .select("id, files")
    .maybeSingle();
  if (req) await deleteRequestFiles(admin, req as { id: string; files: StoredDoc[] });
  revalidatePath("/app/verification");
  revalidatePath("/admin/verification");
}
