/**
 * The app admin's Dashboard: only a super admin, only from the server, and the
 * numbers add up from what is in the database.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, freshDb } from "./harness";

const ADMIN = "00000000-0000-0000-0000-0000000e0dee";
const OWNER = "00000000-0000-0000-0000-0000000e00a1";
const SOLO = "00000000-0000-0000-0000-0000000e00b1";
const BUYER = "00000000-0000-0000-0000-0000000e00c1";

let db: PGlite;
let biz: string;
let soloBiz: string;

type Dashboard = {
  people: Record<string, number>;
  signups: { day: string; sellers: number; buyers: number }[];
  plans: { code: string; businesses: number; buyers: number; paying: number; price_minor: number }[];
  revenue: Record<string, number>;
  revenue_by_month: { month: string; plans: number; credits: number }[];
  usage: Record<string, number>;
  activity: Record<string, number>;
  attention: Record<string, number>;
  businesses: { id: string; name: string; plan: string; paying: boolean; replies: number; replies_limit: number | null; asks: number; listings: number; credits: number; members: number }[];
};

const business = (user: string, name: string) => as(db, user, async () => (await db.query<{ id: string }>(`select public.create_business($1) as id`, [name])).rows[0]!.id);
const dashboard = () => db.query<{ d: Dashboard }>(`select public.admin_dashboard($1) as d`, [ADMIN]).then((r) => r.rows[0]!.d);
const planId = (code: string) => db.query<{ id: string }>(`select id from public.plans where code = $1`, [code]).then((r) => r.rows[0]!.id);

beforeAll(async () => {
  db = await freshDb();
  await db.exec(`
    insert into auth.users (id, email, last_sign_in_at, raw_user_meta_data) values
      ('${ADMIN}', 'admin@example.test', now(), '{"full_name":"App Admin"}'),
      ('${OWNER}', 'owner@example.test', now() - interval '3 days', '{"full_name":"Olivia Owner"}'),
      ('${SOLO}', 'solo@example.test', null, '{"full_name":"Sam Solo"}'),
      ('${BUYER}', 'buyer@example.test', now() - interval '2 hours', '{"full_name":"Bea Buyer","account_type":"buyer"}');
  `);
  await db.query(`update public.profiles set is_superadmin = true where id = $1`, [ADMIN]);
  biz = await business(OWNER, "Owner Realty (test)");
  soloBiz = await business(SOLO, "Solo Homes (test)");

  // Owner Realty pays for Pro by GCash; Solo Homes gets Basic free from an admin.
  const pro = await planId("pro");
  const basic = await planId("basic");
  await db.query(
    `insert into public.subscriptions (business_id, plan_id, current_period_start, current_period_end) values
       ($1, $2, now(), now() + interval '30 days'), ($3, $4, now(), now() + interval '30 days')`,
    [biz, pro, soloBiz, basic],
  );
  await db.query(
    `insert into public.payments (business_id, plan_id, amount_minor, method, reference, payer_name, status, reviewed_at, period_start, period_end) values
       ($1, $2, 99900, 'gcash', '1234567890123', 'Olivia Owner', 'confirmed', now(), now(), now() + interval '30 days'),
       ($3, $4, 0, 'complimentary', null, null, 'confirmed', now(), now(), now() + interval '30 days')`,
    [biz, pro, soloBiz, basic],
  );
  await db.query(
    `insert into public.payments (business_id, pack_code, amount_minor, method, reference, payer_name, status, reviewed_at)
       values ($1, (select code from public.credit_packs order by sort_order limit 1), 14900, 'gcash', '1234567890124', 'Olivia Owner', 'confirmed', now())`,
    [biz],
  );
  await db.query(`insert into public.ai_credit_lots (business_id, credits, remaining, expires_at) values ($1, 1000, 998, now() + interval '1 year')`, [biz]);
  await db.query(`insert into public.ai_uses (business_id, feature, credits) values ($1, 'ask', 2), ($1, 'ask', 0)`, [biz]);

  await db.query(
    `insert into public.properties (business_id, name, type, location, price_minor, created_by, is_public) values
       ($1, 'House A (test)', 'house_and_lot', 'Pototan', 250000000, $2, true),
       ($1, 'House B (test)', 'house_and_lot', 'Pototan', 260000000, $2, false)`,
    [biz, OWNER],
  );
});

describe("the dashboard", () => {
  it("runs only on the server and only for a super admin", async () => {
    await expect(as(db, ADMIN, () => db.query(`select public.admin_dashboard($1)`, [ADMIN]))).rejects.toThrow(/permission denied/);
    await expect(db.query(`select public.admin_dashboard($1)`, [OWNER])).rejects.toThrow(/only a super admin/);
  });

  it("counts people, sign-ins and sign-ups", async () => {
    const d = await dashboard();
    expect(d.people).toMatchObject({ total: 4, sellers: 3, buyers: 1, new_today: 4, signed_in_1d: 2, signed_in_7d: 3, restricted: 0 });
    expect(d.signups).toHaveLength(30);
    expect(d.signups.at(-1)).toMatchObject({ sellers: 3, buyers: 1 });
  });

  it("counts plans and tells paid from given", async () => {
    const d = await dashboard();
    const plan = (code: string) => d.plans.find((p) => p.code === code)!;
    expect(plan("pro")).toMatchObject({ businesses: 1, paying: 1, price_minor: 99900 });
    expect(plan("basic")).toMatchObject({ businesses: 1, paying: 0 });
    expect(plan("free").businesses).toBe(0);
  });

  it("adds up GCash money only, plans and credits apart", async () => {
    const d = await dashboard();
    expect(d.revenue).toMatchObject({ this_month: 114800, plans_this_month: 99900, credits_this_month: 14900, all_time: 114800, payments_all_time: 2 });
    expect(d.revenue_by_month).toHaveLength(6);
    expect(d.revenue_by_month.at(-1)).toMatchObject({ plans: 99900, credits: 14900 });
  });

  it("counts AI use, credits and listings, and lists each business busiest first", async () => {
    const d = await dashboard();
    expect(d.usage).toMatchObject({ ask: 2, credits_sold: 1000, credits_used: 2, credits_left: 998 });
    expect(d.activity).toMatchObject({ listings: 2, public_listings: 1, new_listings: 2 });
    expect(d.attention.unverified_selling).toBe(1);
    expect(d.businesses.map((b) => b.name)).toEqual(["Owner Realty (test)", "Solo Homes (test)"]);
    expect(d.businesses[0]).toMatchObject({ plan: "pro", paying: true, asks: 2, listings: 2, credits: 998, members: 1, replies_limit: 6000 });
    expect(d.businesses[1]).toMatchObject({ plan: "basic", paying: false, replies_limit: 3000 });
  });
});
