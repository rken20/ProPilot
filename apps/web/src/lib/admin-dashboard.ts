/** The app admin's Dashboard: the shape admin_dashboard returns, and the sums worked out from it. */

export type DashboardPlan = {
  code: string;
  name: string;
  price_minor: number;
  businesses: number;
  buyers: number;
  paying: number;
};

export type DashboardBusiness = {
  id: string;
  name: string;
  created_at: string;
  plan: string;
  plan_name: string;
  plan_until: string | null;
  paying: boolean;
  restricted: boolean;
  verified: boolean;
  members: number;
  listings: number;
  replies: number;
  replies_limit: number | null;
  asks: number;
  asks_limit: number | null;
  credits: number;
  leads: number;
  last_sign_in: string | null;
};

export type Dashboard = {
  generated_at: string;
  people: {
    total: number;
    sellers: number;
    buyers: number;
    new_today: number;
    new_7d: number;
    new_30d: number;
    signed_in_1d: number;
    signed_in_7d: number;
    signed_in_30d: number;
    restricted: number;
  };
  signups: { day: string; sellers: number; buyers: number }[];
  plans: DashboardPlan[];
  revenue: {
    this_month: number;
    plans_this_month: number;
    credits_this_month: number;
    last_month: number;
    all_time: number;
    payments_all_time: number;
  };
  revenue_by_month: { month: string; plans: number; credits: number }[];
  usage: {
    ai_replies: number;
    ai_replies_last_month: number;
    ask: number;
    price_checks: number;
    video_ads: number;
    credits_sold: number;
    credits_used: number;
    credits_left: number;
  };
  activity: {
    listings: number;
    public_listings: number;
    new_listings: number;
    new_leads: number;
    deals_won: number;
    new_chats: number;
    viewing_requests: number;
    facebook_posts: number;
    boosts_running: number;
    boost_spend_minor: number;
  };
  attention: {
    pending_payments: number;
    open_reports: number;
    pending_verifications: number;
    unverified_selling: number;
    failed_posts_7d: number;
    failed_boosts_7d: number;
    agent_errors_1d: number;
    restricted: number;
  };
  businesses: DashboardBusiness[];
};

/**
 * What one use costs MyHomeSeller, in pesos, at typical use. From the "MyHomeSeller costs per
 * feature and future features" Sheet (Features today, column B; fixed costs on Summary), read
 * 2 Dec 2026. Update these when the Sheet's prices change.
 */
export const COST_PER_USE = {
  reply: 0.025,
  ask: 0.045,
  priceCheck: 3.4,
  videoAd: 0.061,
} as const;
export const FIXED_COSTS_A_MONTH = 4587;

/** Paid plans count toward monthly recurring revenue only when a GCash payment covers today. */
export function monthlyRecurring(plans: DashboardPlan[]): number {
  return plans.reduce((sum, p) => sum + p.paying * p.price_minor, 0);
}

/** The AI cost this month, in pesos, estimated from the counted uses. */
export function aiCostThisMonth(u: Dashboard["usage"]): number {
  return (
    u.ai_replies * COST_PER_USE.reply +
    u.ask * COST_PER_USE.ask +
    u.price_checks * COST_PER_USE.priceCheck +
    u.video_ads * COST_PER_USE.videoAd
  );
}

/** GCash money in this month, less the estimated AI cost and the month's fixed costs, in pesos. */
export function roughProfitThisMonth(d: Pick<Dashboard, "revenue" | "usage">): number {
  return d.revenue.this_month / 100 - aiCostThisMonth(d.usage) - FIXED_COSTS_A_MONTH;
}

/** How full a monthly allowance is: null when there is no limit to fill. */
export function share(used: number, limit: number | null): number | null {
  if (limit === null || limit <= 0) return null;
  return used / limit;
}

/** Businesses at 80% or more of their AI replies or Ask questions this month. */
export function nearLimit(b: DashboardBusiness): boolean {
  return (share(b.replies, b.replies_limit) ?? 0) >= 0.8 || (share(b.asks, b.asks_limit) ?? 0) >= 0.8;
}

/** "3 days ago", "today", "never": for last sign-ins. */
export function ago(iso: string | null, now: Date): string {
  if (!iso) return "Never";
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? "A month ago" : `${months} months ago`;
}

/** The change from last month, as "+12%" or "−5%", or null when there is nothing to compare. */
export function change(now: number, before: number): string | null {
  if (before <= 0) return null;
  const pct = Math.round(((now - before) / before) * 100);
  return pct >= 0 ? `+${pct}%` : `−${Math.abs(pct)}%`;
}
