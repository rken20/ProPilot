"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { emailOwners } from "@/lib/billing-email";
import { str } from "@/lib/form";
import { siteOrigin } from "@/lib/site";
import { requireSuperAdmin } from "@/lib/superadmin";
import { deleteRequestFiles, type StoredDoc } from "@/lib/verification";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function back(notice: string): never {
  revalidatePath("/admin/verification");
  revalidatePath("/admin");
  redirect(`/admin/verification?notice=${notice}`);
}

/**
 * The super admin's decision on a seller's documents. Approve marks the seller
 * verified with a note of what was checked; reject tells the seller why. The
 * documents are deleted right after either way, and the owners are emailed.
 */
export async function reviewVerification(requestId: string, approve: boolean, form: FormData) {
  const { user, admin } = await requireSuperAdmin();
  const text = str(form, approve ? "note" : "reason").trim().slice(0, approve ? 500 : 300);
  if (!UUID.test(requestId)) back("failed");
  if (!text) back(approve ? "need-note" : "need-reason");

  const { data: businessId, error } = await admin.rpc("admin_review_verification", {
    p_request: requestId,
    p_approve: approve,
    p_text: text,
    p_by: user.id,
  });
  if (error || !businessId) {
    console.error("[admin] verification review failed:", error?.message);
    back("failed");
  }

  const { data: req } = await admin.from("verification_requests").select("id, files").eq("id", requestId).maybeSingle();
  const deleted = req ? await deleteRequestFiles(admin, req as { id: string; files: StoredDoc[] }) : false;

  await emailOwners(
    admin,
    String(businessId),
    approve ? "You're a verified seller on MyHomeSeller" : "About your seller verification",
    approve
      ? [
          ["Result", "Verified. Your listings now show the Verified seller mark."],
          ["Your documents", "Deleted from MyHomeSeller after the check."],
        ]
      : [
          ["Result", "Not verified yet"],
          ["Why", text],
          ["Your documents", "Deleted from MyHomeSeller. You can send new ones any time."],
        ],
    { label: approve ? "See your listings" : "Send new documents", url: `${siteOrigin() ?? "https://myhomeseller.ai"}${approve ? "/app/properties" : "/app/verification"}` },
  );

  revalidatePath("/l/[id]", "page");
  revalidatePath("/properties");
  revalidatePath("/app", "layout");
  revalidatePath("/admin/accounts");
  // The files go even when the decision is saved but deleting fails; the daily clean-up tries again.
  back(deleted ? (approve ? "approved" : "rejected") : "files-left");
}
