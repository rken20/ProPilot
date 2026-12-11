"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadAiBudget } from "@/lib/api-budget";
import { str } from "@/lib/form";
import { requireSuperAdmin } from "@/lib/superadmin";

function back(notice: string): never {
  revalidatePath("/admin/usage");
  revalidatePath("/admin");
  revalidatePath("/app", "layout");
  redirect(`/admin/usage?notice=${notice}`);
}

/** "12.50", "$1,250" → a number of dollars, or null. */
function dollars(raw: string): number | null {
  const s = raw.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n >= 0 && n <= 100_000 ? n : null;
}

/**
 * The owner enters the balance shown on the Anthropic Console's Billing page.
 * From now on the app takes off only what it counts after this moment.
 */
export async function saveBalance(form: FormData) {
  const { user, admin } = await requireSuperAdmin();
  const balance = dollars(str(form, "balance"));
  const lowAt = dollars(str(form, "lowAt") || "5");
  if (balance === null || lowAt === null) back("bad-amount");
  const { spentAllTimeUsd } = await loadAiBudget(admin);
  const { error } = await admin.from("api_budgets").upsert(
    { provider: "anthropic", balance_usd: balance, balance_at: new Date().toISOString(), spent_before_usd: Number(spentAllTimeUsd.toFixed(4)), low_at_usd: lowAt, updated_by: user.id },
    { onConflict: "provider" },
  );
  if (error) {
    console.error("[admin] save balance failed:", error.message);
    back("failed");
  }
  back("saved");
}
