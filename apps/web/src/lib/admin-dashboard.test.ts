import { describe, expect, it } from "vitest";
import {
  FIXED_COSTS_A_MONTH,
  ago,
  aiCostThisMonth,
  change,
  monthlyRecurring,
  nearLimit,
  roughProfitThisMonth,
  share,
  type Dashboard,
  type DashboardBusiness,
} from "./admin-dashboard";

const usage: Dashboard["usage"] = {
  ai_replies: 1000,
  ai_replies_last_month: 0,
  ask: 100,
  price_checks: 10,
  video_ads: 10,
  credits_sold: 0,
  credits_used: 0,
  credits_left: 0,
};

const biz = (over: Partial<DashboardBusiness>): DashboardBusiness => ({
  id: "b",
  name: "Test",
  created_at: "2026-11-01T00:00:00Z",
  plan: "basic",
  plan_name: "Basic",
  plan_until: null,
  paying: true,
  restricted: false,
  verified: false,
  members: 1,
  listings: 0,
  replies: 0,
  replies_limit: 3000,
  asks: 0,
  asks_limit: 150,
  credits: 0,
  leads: 0,
  last_sign_in: null,
  ...over,
});

describe("admin dashboard sums", () => {
  it("counts only paid plans toward monthly revenue", () => {
    expect(
      monthlyRecurring([
        { code: "basic", name: "Basic", price_minor: 49900, businesses: 3, buyers: 0, paying: 2 },
        { code: "pro", name: "Pro", price_minor: 99900, businesses: 1, buyers: 0, paying: 0 },
      ]),
    ).toBe(99800);
  });

  it("estimates the AI cost from the counted uses", () => {
    // 1,000 × 0.025 + 100 × 0.045 + 10 × 3.40 + 10 × 0.061
    expect(aiCostThisMonth(usage)).toBeCloseTo(25 + 4.5 + 34 + 0.61, 5);
  });

  it("takes AI and fixed costs off the money in", () => {
    const revenue = { this_month: 1_000_000, plans_this_month: 0, credits_this_month: 0, last_month: 0, all_time: 0, payments_all_time: 0 };
    expect(roughProfitThisMonth({ revenue, usage })).toBeCloseTo(10_000 - 64.11 - FIXED_COSTS_A_MONTH, 5);
  });

  it("flags a business at 80% of either allowance", () => {
    expect(nearLimit(biz({ replies: 2400 }))).toBe(true);
    expect(nearLimit(biz({ asks: 120 }))).toBe(true);
    expect(nearLimit(biz({ replies: 2399, asks: 119 }))).toBe(false);
    expect(nearLimit(biz({ replies: 9999, replies_limit: null }))).toBe(false);
    expect(share(5, 0)).toBeNull();
  });

  it("says when someone last signed in", () => {
    const now = new Date("2026-12-02T08:00:00Z");
    expect(ago(null, now)).toBe("Never");
    expect(ago("2026-12-02T01:00:00Z", now)).toBe("Today");
    expect(ago("2026-12-01T07:00:00Z", now)).toBe("Yesterday");
    expect(ago("2026-11-22T08:00:00Z", now)).toBe("10 days ago");
    expect(ago("2026-09-01T08:00:00Z", now)).toBe("3 months ago");
  });

  it("compares with last month", () => {
    expect(change(120, 100)).toBe("+20%");
    expect(change(95, 100)).toBe("−5%");
    expect(change(5, 0)).toBeNull();
  });
});
