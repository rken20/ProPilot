"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMemberships, getUser } from "@/lib/auth";
import { PLAN_COOKIE, afterSetupPath, isPlanCode } from "@/lib/chosen-plan";
import { str } from "@/lib/form";

/**
 * A visitor picks a plan. It is remembered for a week, so it survives sign-up
 * and setting up the business, and then they go on: to sign-up if they have no
 * account, to set up a business if they have no business, or straight to
 * Billing on that plan. Picking a plan charges nothing.
 */
export async function choosePlan(form: FormData) {
  const plan = str(form, "plan");
  if (!isPlanCode(plan)) redirect("/plans");
  (await cookies()).set(PLAN_COOKIE, plan, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 7 * 24 * 3600 });

  if (!(await getUser())) redirect(`/signup?plan=${plan}`);
  if ((await getMemberships()).length === 0) redirect("/onboarding");
  (await cookies()).delete(PLAN_COOKIE);
  redirect(plan === "free" ? "/app" : afterSetupPath(plan));
}
