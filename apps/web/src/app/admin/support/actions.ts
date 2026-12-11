"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { str } from "@/lib/form";
import { requireSuperAdmin } from "@/lib/superadmin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function back(notice: string): never {
  revalidatePath("/admin/support");
  revalidatePath("/app", "layout");
  redirect(`/admin/support?notice=${notice}`);
}

/** Mark a support request resolved, with the admin's own note of what was done (not shown to the person). */
export async function resolveRequest(requestId: string, form: FormData) {
  const { user, admin } = await requireSuperAdmin();
  if (!UUID.test(requestId)) back("failed");
  const note = str(form, "note").trim().slice(0, 2000);
  const { error } = await admin
    .from("support_requests")
    .update({ status: "resolved", resolved_at: new Date().toISOString(), resolved_by: user.id, admin_note: note || null })
    .eq("id", requestId)
    .eq("status", "open");
  if (error) {
    console.error("[admin] resolve request failed:", error.message);
    back("failed");
  }
  back("resolved");
}

/** Put a resolved request back in the open list. */
export async function reopenRequest(requestId: string) {
  const { admin } = await requireSuperAdmin();
  if (!UUID.test(requestId)) back("failed");
  const { error } = await admin.from("support_requests").update({ status: "open", resolved_at: null, resolved_by: null }).eq("id", requestId);
  if (error) back("failed");
  back("reopened");
}

/** Mark an error as dealt with, so it leaves the list. */
export async function resolveError(errorId: string) {
  const { admin } = await requireSuperAdmin();
  if (!UUID.test(errorId)) back("failed");
  const { error } = await admin.from("app_errors").update({ resolved_at: new Date().toISOString() }).eq("id", errorId);
  if (error) back("failed");
  back("error-resolved");
}
