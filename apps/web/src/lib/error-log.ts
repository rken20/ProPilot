import "server-only";
import { DEMO } from "@/lib/demo";
import { createAdminClient } from "@/lib/supabase/admin";

export type AppErrorSource = "server" | "client" | "ai" | "email";

/** What a reference looks like: shown to the person, quoted to support, searched in Admin. */
export const ERROR_REF = /^MH-[0-9A-F]{6}$/;

/**
 * An error's own text, made safe to keep: one line, no long tokens (keys, JWTs,
 * signed URLs), no email addresses, 1,000 characters at most.
 */
export function tidyErrorMessage(raw: unknown): string {
  const text = raw instanceof Error ? raw.message : typeof raw === "string" ? raw : "Unknown error";
  return (
    text
      .replace(/\s+/g, " ")
      .replace(/[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+/g, "[email]")
      .replace(/[A-Za-z0-9_\-+/=.]{40,}/g, "[long value]")
      .trim()
      .slice(0, 1000) || "Unknown error"
  );
}

/** A page's path without its query string: the query can carry tokens and what someone typed. */
export function tidyPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const path = raw.split(/[?#]/)[0]!.slice(0, 300);
  return path.startsWith("/") ? path : null;
}

/**
 * Records an error in the log and returns its reference, or null when it
 * couldn't be recorded. Never throws: logging an error must not cause one.
 */
export async function logAppError(e: {
  source: AppErrorSource;
  message: unknown;
  digest?: string | null;
  path?: string | null;
  route?: string | null;
  userId?: string | null;
  businessId?: string | null;
}): Promise<string | null> {
  if (DEMO) return null;
  try {
    const admin = createAdminClient();
    if (!admin) return null;
    const { data, error } = await admin.rpc("log_app_error", {
      p_source: e.source,
      p_digest: e.digest ? String(e.digest).slice(0, 80) : null,
      p_message: tidyErrorMessage(e.message),
      p_path: tidyPath(e.path),
      p_route: e.route ? e.route.slice(0, 200) : null,
      p_user: e.userId ?? null,
      p_business: e.businessId ?? null,
    });
    if (error) {
      console.error("[error-log] not recorded:", error.message);
      return null;
    }
    return typeof data === "string" ? data : null;
  } catch (err) {
    console.error("[error-log] not recorded:", err instanceof Error ? err.message : err);
    return null;
  }
}
