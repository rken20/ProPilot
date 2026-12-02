import { Alert } from "@/components/ui";
import type { Dashboard } from "@/lib/admin-dashboard";
import { requireSuperAdmin } from "@/lib/superadmin";
import { AdminTabs } from "./admin-tabs";
import { DashboardView } from "./dashboard-view";

export const metadata = { title: "Dashboard · MyHomeSeller admin" };

/** MyHomeSeller super admins only: people, plans, money, AI use and what needs a look, across the whole app. */
export default async function AdminDashboardPage() {
  const { user, admin } = await requireSuperAdmin();
  const { data, error } = await admin.rpc("admin_dashboard", { p_by: user.id });
  if (error) console.error("[admin] dashboard failed:", error.message);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <AdminTabs current="/admin" />
      {data ? (
        <DashboardView d={data as Dashboard} now={new Date()} />
      ) : (
        <Alert>The dashboard couldn&apos;t load its numbers. Try again in a minute.</Alert>
      )}
    </main>
  );
}
