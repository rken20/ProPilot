"use server";

import type { Say } from "@/lib/lang";
import { siteSay } from "@/lib/lang-server";
import { redirect } from "next/navigation";
import { emailSchema, passwordSchema, signInSchema, signUpSchema } from "@propilot/shared";
import { getOrigin } from "@/lib/auth";
import { isGoogleEnabled } from "@/lib/auth-providers";
import { fieldErrorsFrom, safeNext, str, type FormState } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";
import { loginEmail, usernameOf } from "@/lib/username-login";
import { TERMS_VERSION } from "@/lib/legal";

export async function signUp(_prev: FormState, form: FormData): Promise<FormState> {
  const say = await siteSay();
  const parsed = signUpSchema.safeParse({
    fullName: str(form, "fullName"),
    email: str(form, "email"),
    password: str(form, "password"),
    accountType: "agent",
  });
  const data = { fullName: str(form, "fullName"), email: str(form, "email") };
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error, say), data };
  // The box is required in the browser; this is for a form sent without it.
  if (form.get("agree") !== "yes") {
    return { fieldErrors: { agree: say("Please agree to the Terms of Use and Privacy Policy to create an account.", "Paki-agree muna sa Terms of Use at Privacy Policy para makagawa ng account.") }, data };
  }

  const next = safeNext(str(form, "next"), "/onboarding");
  const supabase = await createClient();
  const { data: result, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      // The version agreed to is saved with the new account, with the time, by the database.
      data: { full_name: parsed.data.fullName, account_type: "agent", terms_version: TERMS_VERSION },
      emailRedirectTo: `${await getOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { error: friendlyAuthError(error.message, say), data };

  // If email confirmation is turned off in Supabase, the user is signed in already.
  if (result.session) redirect(next);
  return {
    ok: true,
    message: say(`We sent a confirmation link to ${parsed.data.email}. Open it on this device to finish signing up.`, `Nag-send kami ng confirmation link sa ${parsed.data.email}. Buksan ito sa device na ito para matapos ang pag-sign up.`),
  };
}

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const say = await siteSay();
  // An email, or the username of an account the app owner made for someone without email.
  const parsed = signInSchema.safeParse({ email: loginEmail(str(form, "email")), password: str(form, "password") });
  const data = { email: str(form, "email") };
  if (!parsed.success) {
    const errors = fieldErrorsFrom(parsed.error, say);
    if (errors.email) errors.email = say("Enter your email address or username", "I-type ang email address o username mo");
    return { fieldErrors: errors, data };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const message = /confirm/i.test(error.message)
      ? say("Please confirm your email first. Check your inbox for the link.", "I-confirm muna ang email mo. I-check ang inbox mo para sa link.")
      : say("Email, username or password is incorrect.", "Mali ang email, username o password.");
    return { error: message, data };
  }
  redirect(safeNext(str(form, "next"), "/start"));
}

export async function requestPasswordReset(_prev: FormState, form: FormData): Promise<FormState> {
  const say = await siteSay();
  const typed = str(form, "email").trim();
  // A username account has no inbox. Said for any username-shaped entry, whether or not the account exists.
  if ((typed && !typed.includes("@")) || usernameOf(typed))
    return {
      error: say(
        "Accounts that sign in with a username can't reset by email. Ask the person who gave you the account to set a new password.",
        "Hindi pwedeng mag-reset by email ang accounts na username ang gamit. Hilingin sa nagbigay ng account na mag-set ng bagong password.",
      ),
      data: { email: typed },
    };
  const parsed = emailSchema.safeParse(typed);
  if (!parsed.success) return { fieldErrors: { email: parsed.error.issues[0]!.message }, data: { email: str(form, "email") } };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${await getOrigin()}/auth/callback?next=/reset-password`,
  });
  if (error && /rate limit/i.test(error.message)) return { error: friendlyAuthError(error.message, say), data: { email: parsed.data } };
  // Same answer whether or not the account exists, so emails can't be probed.
  return { ok: true, message: say("If an account exists for that email, a reset link is on its way.", "Kung may account para sa email na iyan, parating na ang reset link.") };
}

export async function updatePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const say = await siteSay();
  const password = str(form, "password");
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return { fieldErrors: { password: parsed.error.issues[0]!.message } };
  if (password !== str(form, "confirm")) return { fieldErrors: { confirm: say("Passwords don't match", "Hindi magkapareho ang passwords") } };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { error: error.message };
  redirect("/app?notice=password-updated");
}

/** Turn Supabase auth errors into plain guidance. */
function friendlyAuthError(message: string, say: Say): string {
  if (/rate limit/i.test(message)) {
    return say("We're sending too many emails right now. Please try again in about an hour.", "Masyadong marami ang ini-email namin ngayon. Paki-try ulit pagkalipas ng mga isang oras.");
  }
  if (/already registered|already exists/i.test(message)) {
    return say("An account with this email already exists. Log in instead, or use a different email.", "May account na para sa email na ito. Mag-log in na lang, o gumamit ng ibang email.");
  }
  if (/password/i.test(message) && /weak|short|least/i.test(message)) {
    return say("Choose a stronger password: at least 10 characters.", "Pumili ng mas matibay na password: hindi bababa sa 10 characters.");
  }
  return say("Couldn't create your account. Please check your details and try again.", "Hindi nagawa ang account mo. I-check ang details mo at subukan ulit.");
}

/** Start Google sign-in. Every account is an owner or agent account. */
export async function signInWithGoogle(form: FormData) {
  const next = str(form, "next");
  if (!(await isGoogleEnabled())) redirect("/login?notice=google-unavailable");
  const supabase = await createClient();
  const callback = new URL(`${await getOrigin()}/auth/callback`);
  if (next) callback.searchParams.set("next", safeNext(next));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.toString() },
  });
  if (error || !data.url) redirect("/login?notice=google-unavailable");
  redirect(data.url);
}
