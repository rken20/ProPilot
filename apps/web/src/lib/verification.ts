import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_BYTES, REVIEW_DAYS, sniffMime, type DocKind, type DocMime } from "./verification-rules";

/**
 * Where sellers' verification documents wait for the admin. Private, with no
 * storage policies: the browser uploads through one-time signed links, the
 * admin opens files through one-minute links, and the server deletes them as
 * soon as the admin decides.
 */
export const VERIFY_BUCKET = "verification-docs";

export type StoredDoc = { kind: DocKind; path: string; mime: DocMime; size: number };
type RequestFiles = { id: string; files: StoredDoc[] | null };

/** Delete a request's documents and note that they're gone. Safe to run twice. */
export async function deleteRequestFiles(admin: SupabaseClient, req: RequestFiles): Promise<boolean> {
  const paths = (req.files ?? []).map((f) => f.path).filter((p) => typeof p === "string" && p.length > 0);
  if (paths.length) {
    const { error } = await admin.storage.from(VERIFY_BUCKET).remove(paths);
    if (error) {
      console.error("[verification] delete failed:", error.message);
      return false;
    }
  }
  const { error } = await admin
    .from("verification_requests")
    .update({ files: [], files_deleted_at: new Date().toISOString() })
    .eq("id", req.id);
  if (error) console.error("[verification] mark deleted failed:", error.message);
  return !error;
}

/**
 * Check one uploaded document is there, no bigger than allowed, and really the
 * kind of file the browser said (by its first bytes). Returns false otherwise.
 */
export async function uploadedFileOk(admin: SupabaseClient, doc: StoredDoc): Promise<boolean> {
  const { data, error } = await admin.storage.from(VERIFY_BUCKET).download(doc.path);
  if (error || !data) return false;
  if (data.size <= 0 || data.size > MAX_BYTES) return false;
  const head = new Uint8Array(await data.slice(0, 16).arrayBuffer());
  return sniffMime(head) === doc.mime;
}

/** A one-minute link to one document, for the admin's eyes only. */
export async function documentLink(admin: SupabaseClient, path: string): Promise<string | null> {
  const { data, error } = await admin.storage.from(VERIFY_BUCKET).createSignedUrl(path, 60);
  return error || !data ? null : data.signedUrl;
}

/**
 * The daily clean-up. Uploads never sent within a day are deleted with their
 * request; requests nobody reviewed in REVIEW_DAYS expire and lose their files;
 * and any decided request whose files are somehow still there loses them.
 */
export async function clearStaleVerifications(admin: SupabaseClient, now = new Date()): Promise<{ abandoned: number; expired: number; cleared: number }> {
  const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  const reviewCutoff = new Date(now.getTime() - REVIEW_DAYS * 24 * 3600 * 1000).toISOString();
  let abandoned = 0;
  let expired = 0;
  let cleared = 0;

  const { data: stale } = await admin.from("verification_requests").select("id, files").eq("status", "uploading").lt("created_at", dayAgo).limit(200);
  for (const r of (stale ?? []) as RequestFiles[]) {
    if (await deleteRequestFiles(admin, r)) {
      await admin.from("verification_requests").delete().eq("id", r.id).eq("status", "uploading");
      abandoned++;
    }
  }

  const { data: old } = await admin.from("verification_requests").select("id, files").eq("status", "pending").lt("submitted_at", reviewCutoff).limit(200);
  for (const r of (old ?? []) as RequestFiles[]) {
    const { error } = await admin.from("verification_requests").update({ status: "expired" }).eq("id", r.id).eq("status", "pending");
    if (!error && (await deleteRequestFiles(admin, r))) expired++;
  }

  const { data: left } = await admin
    .from("verification_requests")
    .select("id, files")
    .in("status", ["approved", "rejected", "expired", "withdrawn"])
    .is("files_deleted_at", null)
    .limit(200);
  for (const r of (left ?? []) as RequestFiles[]) if (await deleteRequestFiles(admin, r)) cleared++;

  return { abandoned, expired, cleared };
}

/** Every document path of these businesses, for deleting an account. */
export async function verificationPaths(admin: SupabaseClient, businessIds: string[]): Promise<string[]> {
  if (!businessIds.length) return [];
  const { data, error } = await admin.from("verification_requests").select("files").in("business_id", businessIds).limit(5000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as { files: StoredDoc[] | null }[]).flatMap((r) => (r.files ?? []).map((f) => f.path)).filter(Boolean);
}
