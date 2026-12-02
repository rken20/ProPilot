import type { NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/superadmin";
import { createAdminClient } from "@/lib/supabase/admin";
import { documentLink, uploadedFileOk, type StoredDoc } from "@/lib/verification";
import { isDocKind } from "@/lib/verification-rules";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nothing = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * A super admin opens one of a seller's verification documents. The link this
 * sends them to works for one minute, is made only when they click, and each
 * opening is written to the audit log.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/admin/verification/[id]/[kind]">) {
  const { id, kind } = await ctx.params;
  const user = await getUser();
  const admin = createAdminClient();
  if (!user || !admin || !UUID.test(id) || !isDocKind(kind) || !(await isSuperAdmin(user.id))) return nothing();

  const { data: req } = await admin.from("verification_requests").select("business_id, status, files").eq("id", id).maybeSingle();
  const doc = ((req?.files ?? []) as StoredDoc[]).find((f) => f.kind === kind);
  if (!req || req.status !== "pending" || !doc) return nothing();
  // Checked again on every opening: an upload link stays usable for a while after the seller sends.
  if (!(await uploadedFileOk(admin, doc))) return new Response("This file isn't a photo or PDF any more. Ask the seller to send it again.", { status: 409, headers: { "Cache-Control": "no-store" } });
  const url = await documentLink(admin, doc.path);
  if (!url) return nothing();

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    action: "admin.seller.document.open",
    target_type: "business",
    target_id: String(req.business_id),
    metadata: { request: id, kind },
  });
  return new Response(null, { status: 303, headers: { Location: url, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
