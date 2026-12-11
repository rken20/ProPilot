import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accountHealth, type HealthFlag } from "@/lib/account-health";
import { businessPlan } from "@/lib/plan";
import { businessUsage } from "@/lib/usage";
import { USAGE_LABEL } from "@/lib/usage-rules";

export type AccountCheck = { businessId: string; name: string; plan: string; flags: HealthFlag[] };

/**
 * The health check for one business, with the service client (Admin only).
 * Every query is scoped to the business.
 */
export async function checkAccount(admin: SupabaseClient, businessId: string): Promise<AccountCheck | null> {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [{ data: biz }, { data: sub }, plan, pages, listings, errors, requests] = await Promise.all([
    admin.from("businesses").select("id, name, restricted_at").eq("id", businessId).maybeSingle(),
    admin.from("subscriptions").select("current_period_end").eq("business_id", businessId).maybeSingle(),
    // The plan in force: Free when the paid period has ended or the business is restricted.
    businessPlan(businessId),
    admin.from("facebook_pages").select("id", { count: "exact", head: true }).eq("business_id", businessId),
    admin.from("properties").select("id", { count: "exact", head: true }).eq("business_id", businessId),
    admin.from("app_errors").select("id", { count: "exact", head: true }).eq("business_id", businessId).gte("last_seen_at", since),
    admin.from("support_requests").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("status", "open"),
  ]);
  if (!biz) return null;
  const restricted = biz.restricted_at !== null;
  const usage = await businessUsage(admin, businessId, plan);
  return {
    businessId,
    name: biz.name as string,
    plan: plan.name,
    flags: accountHealth({
      restricted,
      planCode: plan.code,
      planName: plan.name,
      periodEnd: (sub?.current_period_end as string | null | undefined) ?? null,
      ai: plan.ai,
      facebookPages: pages.count ?? 0,
      listings: listings.count ?? 0,
      usedUp: usage.filter((u) => u.level === "out").map((u) => USAGE_LABEL[u.key].name),
      runningLow: usage.filter((u) => u.level === "low").map((u) => USAGE_LABEL[u.key].name),
      errors7d: errors.count ?? 0,
      openRequests: requests.count ?? 0,
    }),
  };
}
