"use server";

import { revalidatePath } from "next/cache";
import { appSay } from "@/lib/lang-server";
import { requireBusiness, requireUser } from "@/lib/auth";
import { esc, sendEmail } from "@/lib/email";
import { ERROR_REF, tidyPath } from "@/lib/error-log";
import { str } from "@/lib/form";
import { TERMS_VERSION, contactEmail } from "@/lib/legal";
import { SUPPORT_CATEGORIES } from "@/lib/support-rules";
import { createClient } from "@/lib/supabase/server";

export type SupportState = { ok?: boolean; ref?: string; error?: string; values?: { category?: string; message?: string } };

/** Files a support request for the signed-in person. Their account and business are attached by the database, not by the form. */
export async function fileSupportRequest(_prev: SupportState | null, form: FormData): Promise<SupportState> {
  const say = await appSay();
  const user = await requireUser();
  const biz = await requireBusiness();
  const category = str(form, "category");
  const message = str(form, "message").trim();
  const values = { category, message };
  if (!SUPPORT_CATEGORIES.some((c) => c.id === category)) return { values, error: say("Choose what the problem is about.", "Piliin kung tungkol saan ang problema.") };
  if (message.length < 5) return { values, error: say("Tell us what happened, in a sentence or two.", "Ikwento ang nangyari, kahit isa o dalawang sentence.") };
  if (message.length > 2000) return { values, error: say("That's too long. Please keep it under 2,000 characters.", "Masyadong mahaba. Paki-keep sa ilalim ng 2,000 characters.") };
  const errorRef = str(form, "errorRef").trim().toUpperCase();

  const supabase = await createClient();
  const { data: ref, error } = await supabase.rpc("support_request_create", {
    p_business: biz.businessId,
    p_category: category,
    p_message: message,
    p_page: tidyPath(str(form, "page")),
    p_error_ref: ERROR_REF.test(errorRef) ? errorRef : null,
  });
  if (error || typeof ref !== "string") {
    if (error?.message.includes("too many support requests")) {
      return { values, error: say("You've sent five reports today. We have them and will get to them. Please try again tomorrow if something new comes up.", "Lima na ang na-send mong report ngayong araw. Natanggap namin at aasikasuhin. Paki-try ulit bukas kung may bago.") };
    }
    return { values, error: say("We couldn't send your report. Please try again.", "Hindi na-send ang report mo. Paki-try ulit.") };
  }

  // Tell the MyHomeSeller team, when a support address and email are set up. The report is saved either way.
  const to = contactEmail();
  if (to) {
    const label = SUPPORT_CATEGORIES.find((c) => c.id === category)?.label ?? category;
    const lines = [`Support request ${ref}`, `About: ${label}`, `From: ${user.email ?? user.id}`, `Business: ${biz.businessName}`, errorRef && ERROR_REF.test(errorRef) ? `Error reference: ${errorRef}` : null, "", message].filter((l): l is string => l !== null);
    await sendEmail({
      to: [to],
      subject: `Support request ${ref}: ${label}`,
      text: lines.join("\n"),
      html: lines.map((l) => (l ? `<p>${esc(l)}</p>` : "")).join(""),
      replyTo: user.email ?? undefined,
    }).catch(() => undefined);
  }
  revalidatePath("/app/support");
  return { ok: true, ref };
}

/** The signed-in person agrees to the Terms of Use and Privacy Policy in force. */
export async function agreeToTerms(): Promise<void> {
  await requireUser();
  const supabase = await createClient();
  await supabase.rpc("accept_terms", { p_version: TERMS_VERSION });
  revalidatePath("/app", "layout");
}
