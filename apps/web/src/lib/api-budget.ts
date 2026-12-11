import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { estimateLeft, sumUsd, toUsageRow, totalsByKey, type Budget, type UsageRow } from "@/lib/api-prices";

export type AiBudget = {
  budget: Budget;
  /** Why the AI service is refusing calls right now, if it is. */
  problem: "credit" | "key" | null;
  problemSince: string | null;
  /** Everything the app has counted, in US dollars at list prices. */
  spentAllTimeUsd: number;
  left: ReturnType<typeof estimateLeft>;
};

/** Usage between two Manila days (either may be null), added up by model and `by`. Admin only. */
export async function usageBy(admin: SupabaseClient, from: string | null, to: string | null, by: "feature" | "business" | "day" | "all"): Promise<UsageRow[]> {
  const { data, error } = await admin.rpc("api_usage_by", { p_from: from, p_to: to, p_by: by });
  if (error) {
    console.error("[api-usage] read failed:", error.message);
    return [];
  }
  return ((data ?? []) as Record<string, unknown>[]).map(toUsageRow);
}

/** The AI service's balance as the owner last entered it, less what has been counted since. Admin only. */
export async function loadAiBudget(admin: SupabaseClient): Promise<AiBudget> {
  const [{ data: row }, all] = await Promise.all([
    admin.from("api_budgets").select("balance_usd, balance_at, spent_before_usd, low_at_usd, problem, problem_since").eq("provider", "anthropic").maybeSingle(),
    usageBy(admin, null, null, "all"),
  ]);
  const budget: Budget = {
    balanceUsd: row?.balance_usd === null || row?.balance_usd === undefined ? null : Number(row.balance_usd),
    balanceAt: (row?.balance_at as string | null | undefined) ?? null,
    spentBeforeUsd: Number(row?.spent_before_usd ?? 0),
    lowAtUsd: Number(row?.low_at_usd ?? 5),
  };
  const spentAllTimeUsd = sumUsd(totalsByKey(all));
  const problem = row?.problem === "credit" || row?.problem === "key" ? row.problem : null;
  return { budget, problem, problemSince: (row?.problem_since as string | null | undefined) ?? null, spentAllTimeUsd, left: estimateLeft(budget, spentAllTimeUsd) };
}

/** Whether the owner needs to do something about the AI service now. */
export const needsAttention = (b: AiBudget) => b.problem !== null || b.left?.low === true;
