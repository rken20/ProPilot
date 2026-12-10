"use server";

import { appSay } from "@/lib/lang-server";
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { BUSINESS_ROLES, can, canAssignRole, inviteMemberSchema, type BusinessRole } from "@propilot/shared";
import { getOrigin, requireBusiness, requireUser } from "@/lib/auth";
import { fieldErrorsFrom, str, type FormState } from "@/lib/form";
import { SITE_LANG_COOKIE, sayIn, toLang } from "@/lib/lang";
import { businessLang } from "@/lib/lang-server";
import { createClient } from "@/lib/supabase/server";
import { businessPlan } from "@/lib/plan";
import { teamSeatsUsed } from "@/lib/plan-limits";

/** Rename the business. Its name shows in the app and as "listed by" on every public listing page. Owners and admins only (the database enforces it too). */
export async function renameBusiness(_prev: FormState, form: FormData): Promise<FormState> {
  const say = await appSay();
  const biz = await requireBusiness();
  const name = str(form, "businessName").replace(/\s+/g, " ").trim();
  if (!can(biz.role, "business.update")) return { error: say("Only the owner or an admin can rename the business.", "Owner o admin lang ang pwedeng mag-rename ng business."), data: { businessName: name } };
  if (name.length < 2 || name.length > 120) return { fieldErrors: { businessName: say("Use 2 to 120 characters.", "Gumamit ng 2 hanggang 120 characters.") }, data: { businessName: name } };
  const supabase = await createClient();
  const { data, error } = await supabase.from("businesses").update({ name, updated_at: new Date().toISOString() }).eq("id", biz.businessId).select("id");
  if (error || !data?.length) return { error: say("Couldn't save the name. Please try again.", "Hindi na-save ang pangalan. Paki-try ulit."), data: { businessName: name } };
  revalidatePath("/app", "layout");
  return { ok: true, message: say("Saved. Public listing pages show the new name now.", "Na-save na. Ang bagong pangalan na ang makikita sa public listing pages."), data: { businessName: name } };
}

/** One switch for the business: the app's screens for the whole team and the AI's chat replies to buyers. */
export async function setBusinessLanguage(_prev: FormState, form: FormData): Promise<FormState> {
  const biz = await requireBusiness();
  const user = await requireUser();
  const lang = toLang(str(form, "language"));
  const say = sayIn(lang);
  if (!can(biz.role, "business.update")) return { error: sayIn(await businessLang(biz.businessId))("Only the owner or an admin can change the language.", "Owner o admin lang ang pwedeng magpalit ng language.") };
  const supabase = await createClient();
  const { error } = await supabase
    .from("agent_settings")
    .upsert({ business_id: biz.businessId, chat_language: lang, updated_by: user.id, updated_at: new Date().toISOString() });
  if (error) return { error: say("Couldn't save the language. Please try again.", "Hindi na-save ang language. Paki-try ulit.") };
  // The sign-in and home pages on this device follow too.
  (await cookies()).set(SITE_LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", secure: true, httpOnly: true });
  revalidatePath("/app", "layout");
  revalidatePath("/l/[id]", "page");
  return {
    ok: true,
    message: say(
      "Saved. The app, your public listing pages and the AI chat are in English now.",
      "Na-save na. Taglish na ang app, ang public listing pages mo at ang AI chat.",
    ),
  };
}

export async function inviteMember(_prev: FormState, form: FormData): Promise<FormState> {
  const say = await appSay();
  const user = await requireUser();
  const biz = await requireBusiness();
  if (!can(biz.role, "team.invite")) return { error: say("Your role can't invite people.", "Hindi pwedeng mag-invite ang role mo.") };

  const data = { email: str(form, "email"), role: str(form, "role") };
  const parsed = inviteMemberSchema.safeParse(data);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error, say), data };
  if (parsed.data.role === "owner" || !canAssignRole(biz.role, parsed.data.role)) {
    return { fieldErrors: { role: say("You can't invite someone with this role.", "Hindi ka pwedeng mag-invite ng may ganitong role.") }, data };
  }

  // The plan sets how many people a business can have (owner and open invitations included).
  const supabase = await createClient();
  const plan = await businessPlan(biz.businessId);
  if (plan.teamMembers !== null && (await teamSeatsUsed(supabase, biz.businessId)) >= plan.teamMembers) {
    return {
      error: `${plan.name} includes ${plan.teamMembers} team member${plan.teamMembers === 1 ? "" : "s"}. Remove someone or upgrade in Billing to invite more.`,
      data,
    };
  }

  // The raw token only lives in the link; the database stores its SHA-256 hash.
  const token = randomBytes(24).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");

  const { error } = await supabase.from("invitations").insert({
    business_id: biz.businessId,
    email: parsed.data.email,
    role: parsed.data.role,
    token_hash: tokenHash,
    invited_by: user.id,
  });
  // The database checks the team size too (two invitations sent at the same moment both pass the check above).
  if (error?.message.includes("team is full for its plan")) {
    return { error: say("Your team is full for your plan. Remove someone or upgrade in Billing to invite more.", "Puno na ang team mo para sa plan mo. Mag-alis ng tao o mag-upgrade sa Billing para makapag-invite pa."), data };
  }
  if (error) return { error: say("Couldn't create the invitation. Please try again.", "Hindi nagawa ang invitation. Paki-try ulit."), data };

  revalidatePath("/app/team");
  return {
    ok: true,
    message: say(`Invite created for ${parsed.data.email}. Send them this link (valid 7 days):`, `Nagawa na ang invite para kay ${parsed.data.email}. I-send sa kanila ang link na ito (valid nang 7 araw):`),
    data: { link: `${await getOrigin()}/invite/${token}` },
  };
}

export async function revokeInvitation(id: string) {
  const biz = await requireBusiness();
  if (!can(biz.role, "team.invite")) return;
  const supabase = await createClient();
  await supabase.from("invitations").delete().eq("id", id).eq("business_id", biz.businessId);
  revalidatePath("/app/team");
}

export async function changeMemberRole(userId: string, form: FormData) {
  const biz = await requireBusiness();
  const role = str(form, "role") as BusinessRole;
  if (!can(biz.role, "team.changeRole") || !BUSINESS_ROLES.includes(role) || role === "owner") return;
  if (!canAssignRole(biz.role, role)) return;
  const supabase = await createClient();
  // RLS and the guard trigger re-check this in the database.
  await supabase.from("business_members").update({ role }).eq("business_id", biz.businessId).eq("user_id", userId);
  revalidatePath("/app/team");
}

export async function setMemberActive(userId: string, active: boolean) {
  const biz = await requireBusiness();
  if (!can(biz.role, "team.remove")) return;
  const supabase = await createClient();
  if (active) {
    const plan = await businessPlan(biz.businessId);
    if (plan.teamMembers !== null && (await teamSeatsUsed(supabase, biz.businessId)) >= plan.teamMembers) return;
  }
  await supabase
    .from("business_members")
    .update({ status: active ? "active" : "deactivated" })
    .eq("business_id", biz.businessId)
    .eq("user_id", userId);
  revalidatePath("/app/team");
}
