/**
 * The plan a visitor picked on the Choose a plan page, before they have an
 * account. It rides in a cookie through sign-up (email confirmation or Google)
 * and setting up the business, and then opens Billing on that plan.
 */

export const PLAN_COOKIE = "pp_plan";
export const PLAN_CODES = ["free", "basic", "pro", "agency"] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export const isPlanCode = (v: unknown): v is PlanCode => typeof v === "string" && (PLAN_CODES as readonly string[]).includes(v);

/** Where a new owner lands once their business exists: Billing on the plan they picked, or the dashboard on Free. */
export function afterSetupPath(chosen: unknown): string {
  return isPlanCode(chosen) && chosen !== "free" ? `/app/billing?plan=${chosen}#plans` : "/app?notice=welcome";
}
