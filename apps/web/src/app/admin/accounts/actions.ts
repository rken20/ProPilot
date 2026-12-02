"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { passwordSchema } from "@propilot/shared";
import { validUntil } from "@/lib/admin-accounts";
import { getMemberships } from "@/lib/auth";
import { emailUser } from "@/lib/billing-email";
import { str } from "@/lib/form";
import { AVATAR_BUCKET, MEDIA_BUCKET } from "@/lib/media";
import { siteOrigin } from "@/lib/site";
import { businessPlan } from "@/lib/plan";
import { teamSeatsUsed } from "@/lib/plan-limits";
import { requireSuperAdmin } from "@/lib/superadmin";
import { cleanUsername, sameLogin, usernameEmail, usernameOf } from "@/lib/username-login";
import { VERIFY_BUCKET, verificationPaths } from "@/lib/verification";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLANS = ["free", "basic", "pro", "agency"];

/** Back to the list, keeping the search, with a notice saying what happened. */
function back(form: FormData, notice: string): never {
  const q = str(form, "q").slice(0, 100);
  revalidatePath("/admin/accounts");
  redirect(
    `/admin/accounts?${new URLSearchParams({ ...(q ? { q } : {}), notice }).toString()}`,
  );
}

/** Put a business on a plan until a date, or back on Free. Nothing is charged. */
export async function setPlan(businessId: string, form: FormData) {
  const { user, admin } = await requireSuperAdmin();
  const plan = str(form, "plan");
  const until = str(form, "until");
  if (!UUID.test(businessId) || !PLANS.includes(plan))
    back(form, "plan-failed");
  if (plan !== "free" && !validUntil(until, new Date())) back(form, "bad-date");
  const { error } = await admin.rpc("admin_set_plan", {
    p_business: businessId,
    p_plan_code: plan,
    p_until: plan === "free" ? null : until,
    p_by: user.id,
  });
  if (error) {
    console.error("[admin] set plan failed:", error.message);
    back(form, "plan-failed");
  }
  revalidatePath("/app", "layout");
  back(form, "plan-saved");
}

/** Restrict an account, or lift the restriction. */
export async function setRestricted(
  userId: string,
  restricted: boolean,
  form: FormData,
) {
  const { user, admin } = await requireSuperAdmin();
  if (!UUID.test(userId) || userId === user.id) back(form, "not-allowed");
  const { error } = await admin.rpc("admin_set_restricted", {
    p_user: userId,
    p_restricted: restricted,
    p_by: user.id,
  });
  if (error) {
    console.error("[admin] restrict failed:", error.message);
    back(
      form,
      /super admin|your own/.test(error.message)
        ? "not-allowed"
        : "restrict-failed",
    );
  }
  // Their public listing pages come down, or go back up.
  revalidatePath("/l/[id]", "page");
  revalidatePath("/app", "layout");
  back(form, restricted ? "restricted" : "unrestricted");
}

/**
 * Mark a business as a verified seller, or take the mark away. The proof is
 * checked outside the app; only the decision and a note on what was checked
 * are kept.
 */
export async function setVerified(businessId: string, verified: boolean, form: FormData) {
  const { user, admin } = await requireSuperAdmin();
  const note = str(form, "note").trim().slice(0, 500);
  if (!UUID.test(businessId) || (verified && !note)) back(form, "verify-failed");
  const { error } = await admin.rpc("admin_set_verified", {
    p_business: businessId,
    p_verified: verified,
    p_note: note || null,
    p_by: user.id,
  });
  if (error) {
    console.error("[admin] verify failed:", error.message);
    back(form, "verify-failed");
  }
  revalidatePath("/l/[id]", "page");
  revalidatePath("/properties");
  revalidatePath("/app", "layout");
  back(form, verified ? "verified" : "unverified");
}

/**
 * The app owner makes another account an app admin, or takes that back. To add
 * one, the owner types the account's email first, since an admin can confirm
 * payments, delete accounts and open sellers' verification documents. The
 * database checks again that it is the owner asking.
 */
export async function setAdmin(userId: string, makeAdmin: boolean, form: FormData) {
  const { user, admin } = await requireSuperAdmin();
  if (!UUID.test(userId) || userId === user.id) back(form, "admin-not-allowed");
  if (makeAdmin) {
    const { data: target } = await admin.auth.admin.getUserById(userId);
    if (!sameLogin(str(form, "confirm"), target?.user?.email)) back(form, "admin-email-mismatch");
  }
  const { error } = await admin.rpc("admin_set_admin", { p_user: userId, p_admin: makeAdmin, p_by: user.id });
  if (error) {
    console.error("[admin] set admin failed:", error.message);
    back(form, /only the app owner|your own|stays an admin/.test(error.message) ? "admin-not-allowed" : /restriction/.test(error.message) ? "admin-restricted" : "admin-failed");
  }
  await emailUser(
    admin,
    userId,
    makeAdmin ? "You're now a MyHomeSeller admin" : "Your MyHomeSeller admin access was removed",
    makeAdmin
      ? [
          ["What changed", "The owner of MyHomeSeller made your account an app admin."],
          ["What you can do", "Check GCash payments, manage accounts and plans, review listing reports and verify sellers."],
          ["Where", "Open MyHomeSeller, then Settings."],
        ]
      : [["What changed", "Your account is no longer an app admin. Your own business and listings are untouched."]],
    { label: "Open MyHomeSeller", url: `${siteOrigin() ?? "https://myhomeseller.ai"}/app` },
  ).catch((e) => console.error("[admin] admin email failed:", e instanceof Error ? e.message : String(e)));
  revalidatePath("/app", "layout");
  back(form, makeAdmin ? "admin-added" : "admin-removed");
}

/** Whether this signed-in admin is the app owner: the one person who makes sign-ins and admins. */
async function isAppOwner(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await admin.from("profiles").select("is_app_owner").eq("id", userId).maybeSingle();
  return data?.is_app_owner === true;
}

/**
 * The app owner creates a sign-in for someone who doesn't use email: a
 * username and a password the owner types. Optionally the new account is made
 * an app admin and added to one of the owner's businesses as an Admin, so the
 * person lands in a working app. The password is passed straight to the
 * sign-in service: it is never stored by the app, logged or put in a link.
 */
export async function createLogin(form: FormData) {
  const { user, admin } = await requireSuperAdmin();
  if (!(await isAppOwner(admin, user.id))) back(form, "admin-not-allowed");

  const fullName = str(form, "fullName").replace(/\s+/g, " ").trim();
  const username = cleanUsername(str(form, "username"));
  const password = passwordSchema.safeParse(str(form, "password"));
  if (fullName.length < 2 || fullName.length > 120) back(form, "login-name");
  if (!username) back(form, "login-username");
  if (!password.success) back(form, "login-password");
  if (password.data !== str(form, "confirmPassword")) back(form, "login-mismatch");

  // Which of the owner's businesses to add them to, if any: it must be one the owner owns, with a seat free.
  const joinId = str(form, "business");
  let join: { businessId: string } | null = null;
  if (joinId) {
    const mine = (await getMemberships()).find((m) => m.businessId === joinId && m.role === "owner");
    if (!mine) back(form, "login-failed");
    const plan = await businessPlan(joinId);
    if (plan.teamMembers !== null && (await teamSeatsUsed(admin, joinId)) >= plan.teamMembers) back(form, "login-seats");
    join = { businessId: joinId };
  }

  const { data: created, error } = await admin.auth.admin.createUser({
    email: usernameEmail(username),
    password: password.data,
    email_confirm: true,
    user_metadata: { full_name: fullName, account_type: "agent" },
  });
  if (error || !created.user) {
    console.error("[admin] create sign-in failed:", error?.message);
    back(form, /already|exists|registered/i.test(error?.message ?? "") ? "login-taken" : "login-failed");
  }
  const newId = created.user.id;
  await admin.from("audit_logs").insert({ actor_id: user.id, action: "admin.login.create", target_type: "user", target_id: newId, metadata: { username } });

  let partial = false;
  if (join) {
    const { error: joinError } = await admin.from("business_members").insert({ business_id: join.businessId, user_id: newId, role: "admin", status: "active" });
    if (joinError) {
      console.error("[admin] add new sign-in to business failed:", joinError.message);
      partial = true;
    }
  }
  if (str(form, "makeAdmin") === "on") {
    const { error: adminError } = await admin.rpc("admin_set_admin", { p_user: newId, p_admin: true, p_by: user.id });
    if (adminError) {
      console.error("[admin] make new sign-in admin failed:", adminError.message);
      partial = true;
    }
  }
  revalidatePath("/app", "layout");
  back(form, partial ? "login-partial" : "login-created");
}

/**
 * The app owner sets a new password on a username account, which has no email
 * to reset by. Never on an account with a real email: that person resets their
 * own from the sign-in page.
 */
export async function setLoginPassword(userId: string, form: FormData) {
  const { user, admin } = await requireSuperAdmin();
  if (!UUID.test(userId) || userId === user.id || !(await isAppOwner(admin, user.id))) back(form, "admin-not-allowed");
  const { data: target } = await admin.auth.admin.getUserById(userId);
  if (!usernameOf(target?.user?.email)) back(form, "admin-not-allowed");
  const password = passwordSchema.safeParse(str(form, "password"));
  if (!password.success) back(form, "login-password");
  if (password.data !== str(form, "confirmPassword")) back(form, "login-mismatch");

  const { error } = await admin.auth.admin.updateUserById(userId, { password: password.data });
  if (error) {
    console.error("[admin] set password failed:", error.message);
    back(form, "password-failed");
  }
  await admin.from("audit_logs").insert({ actor_id: user.id, action: "admin.login.password", target_type: "user", target_id: userId });
  back(form, "password-set");
}

/** Every photo file of the businesses about to be deleted. The API returns 1,000 rows at a time. */
async function mediaFiles(
  admin: SupabaseClient,
  businessIds: string[],
): Promise<string[]> {
  const files: string[] = [];
  if (!businessIds.length) return files;
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await admin
      .from("property_media")
      .select("storage_path, thumb_path")
      .in("business_id", businessIds)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const m of data ?? [])
      for (const f of [m.storage_path, m.thumb_path])
        if (typeof f === "string" && f) files.push(f);
    if ((data?.length ?? 0) < 1000) break;
  }
  return files;
}

/** Remove files from a bucket, a hundred at a time. Returns false if any batch failed. */
async function removeFiles(
  admin: SupabaseClient,
  bucket: string,
  files: string[],
): Promise<boolean> {
  let ok = true;
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await admin.storage
      .from(bucket)
      .remove(files.slice(i, i + 100));
    if (error) {
      ok = false;
      console.error("[admin] removing files failed:", error.message);
    }
  }
  return ok;
}

/**
 * Delete an account for good: the businesses only this person owns (with their
 * listings, photos, leads and messages), their membership of other businesses,
 * their profile and their sign-in. The admin types the account's email first.
 */
export async function deleteAccount(userId: string, form: FormData) {
  const { user, admin } = await requireSuperAdmin();
  if (!UUID.test(userId) || userId === user.id) back(form, "not-allowed");

  const { data: target } = await admin.auth.admin.getUserById(userId);
  if (!sameLogin(str(form, "confirm"), target?.user?.email))
    back(form, "email-mismatch");

  // Read what to remove from storage before the records that name the files are gone.
  let files: string[] = [];
  let docs: string[] = [];
  let avatar: string | null = null;
  try {
    const { data: doomed, error } = await admin.rpc(
      "admin_account_businesses",
      { p_user: userId, p_by: user.id },
    );
    if (error) throw new Error(error.message);
    const doomedIds = ((doomed ?? []) as Array<{ business_id: string }>).map(
      (d) => d.business_id,
    );
    files = await mediaFiles(admin, doomedIds);
    docs = await verificationPaths(admin, doomedIds);
    avatar =
      ((
        await admin
          .from("profiles")
          .select("avatar_path")
          .eq("id", userId)
          .maybeSingle()
      ).data?.avatar_path as string | null) ?? null;
  } catch (e) {
    console.error(
      "[admin] delete account, reading files failed:",
      e instanceof Error ? e.message : String(e),
    );
    back(form, "delete-failed");
  }

  const { error } = await admin.rpc("admin_delete_account", {
    p_user: userId,
    p_by: user.id,
  });
  if (error) {
    console.error("[admin] delete account failed:", error.message);
    back(
      form,
      /super admin|your own/.test(error.message)
        ? "not-allowed"
        : "delete-failed",
    );
  }

  const filesGone =
    (await removeFiles(admin, MEDIA_BUCKET, files)) &&
    (await removeFiles(admin, VERIFY_BUCKET, docs)) &&
    (avatar ? await removeFiles(admin, AVATAR_BUCKET, [avatar]) : true);
  const { error: authError } = await admin.auth.admin.deleteUser(userId);
  revalidatePath("/l/[id]", "page");
  revalidatePath("/app", "layout");
  if (authError) {
    console.error("[admin] delete sign-in failed:", authError.message);
    back(form, "signin-left");
  }
  back(form, filesGone ? "deleted" : "files-left");
}
