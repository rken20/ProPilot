import { DEMO } from "@/lib/demo";
import { Alert } from "@/components/ui";
import type { Dashboard } from "@/lib/admin-dashboard";
import { requireSuperAdmin } from "@/lib/superadmin";
import { greeting, longDate } from "@/lib/time";
import { AdminTabs } from "./admin-tabs";
import { ApiAlert } from "@/components/api-alert";
import { loadAiBudget, needsAttention } from "@/lib/api-budget";
import { DashboardView } from "./dashboard-view";

export const metadata = { title: "Dashboard · MyHomeSeller admin" };

/** MyHomeSeller super admins only: people, plans, money, AI use and what needs a look, across the whole app. */
export default async function AdminDashboardPage() {
  const { user, admin } = await requireSuperAdmin();
  const [{ data, error }, { data: me }] = await Promise.all([
    admin.rpc("admin_dashboard", { p_by: user.id }),
    admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  if (error) console.error("[admin] dashboard failed:", error.message);
  const budget = await loadAiBudget(admin).catch(() => null);
  const aiBudget = budget && needsAttention(budget) ? budget : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <AdminTabs current="/admin" />
      {aiBudget ? <ApiAlert budget={aiBudget} /> : null}
      {data ? (
        <DashboardView d={data as Dashboard} now={new Date()} greetingText={DEMO ? "Welcome" : greeting()} dateText={longDate()} name={(me?.full_name as string | undefined)?.trim() ?? ""} />
      ) : (
        <Alert>The dashboard couldn&apos;t load its numbers. Try again in a minute.</Alert>
      )}
    </main>
  );
}
