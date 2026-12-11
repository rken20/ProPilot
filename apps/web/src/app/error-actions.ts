"use server";

import { cookies } from "next/headers";
import { BUSINESS_COOKIE, getMemberships, getUser } from "@/lib/auth";
import { logAppError } from "@/lib/error-log";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Called by the error screen: ties the error to the person who saw it and
 * returns the reference to show them. A signed-in person can report a browser
 * error (20 an hour). Someone signed out can only add to an error the server
 * already recorded, so the log can't be filled from outside.
 */
export async function reportError(input: { digest?: string; message?: string; path?: string }): Promise<{ ref: string | null }> {
  try {
    const digest = typeof input.digest === "string" && /^[\w-]{1,80}$/.test(input.digest) ? input.digest : null;
    const user = await getUser();
    if (!user && !digest) return { ref: null };
    let businessId: string | null = null;
    if (user) {
      const supabase = await createClient();
      const { data: allowed } = await supabase.rpc("consume_rate_limit", { p_bucket: "error_report", p_limit: 20, p_window_seconds: 3600 });
      if (allowed === false) return { ref: null };
      const memberships = await getMemberships();
      const chosen = (await cookies()).get(BUSINESS_COOKIE)?.value;
      businessId = (memberships.find((m) => m.businessId === chosen) ?? memberships[0])?.businessId ?? null;
    }
    if (!user) {
      // Signed out: only add to an error the server has already recorded. Nothing new is written.
      const admin = createAdminClient();
      const since = new Date(Date.now() - 3600_000).toISOString();
      const { data: known } = admin ? await admin.from("app_errors").select("ref").eq("digest", digest!).gte("created_at", since).limit(1).maybeSingle() : { data: null };
      return { ref: (known?.ref as string | undefined) ?? null };
    }
    const ref = await logAppError({
      source: "client",
      digest,
      message: typeof input.message === "string" ? input.message : "",
      path: typeof input.path === "string" ? input.path : null,
      userId: user.id,
      businessId,
    });
    return { ref };
  } catch {
    return { ref: null };
  }
}
