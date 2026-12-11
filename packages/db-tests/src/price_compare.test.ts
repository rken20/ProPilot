/**
 * "Compare my price nearby" (11 Dec 2026): size and rooms on a listing, price
 * checks on every paid plan, and AI credits for checks past the month's.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, freshDb } from "./harness";

const OWNER = "00000000-0000-0000-0000-0000000091a1";
const RIVAL = "00000000-0000-0000-0000-0000000091a2";
let db: PGlite;
let biz: string;
let listing: string;

const start = (limit: number | null, credits: number, user = OWNER) =>
  db
    .query<{ id: string | null }>(`select public.price_check_start($1, $2, $3, $4, '{"location":"Pasig"}'::jsonb, $5) as id`, [biz, user, limit, listing, credits])
    .then((r) => r.rows[0]!.id);
const finish = (id: string) =>
  db.query<{ n: number }>(`select public.price_check_finish($1, $2, '{"basis":"comparables"}'::jsonb) as n`, [id, biz]).then((r) => r.rows[0]!.n);
const balance = () => db.query<{ n: number }>(`select public.ai_credit_balance($1) as n`, [biz]).then((r) => r.rows[0]!.n);
const check = (id: string) => db.query<{ credits: number; done: boolean }>(`select credits, result is not null as done from public.price_checks where id = $1`, [id]).then((r) => r.rows[0]!);

beforeAll(async () => {
  db = await freshDb();
  await db.exec(`
    insert into auth.users (id, email, raw_user_meta_data) values
      ('${OWNER}', 'owner@example.test', '{"full_name":"Owner"}'),
      ('${RIVAL}', 'rival@example.test', '{"full_name":"Rival"}');
  `);
  biz = await as(db, OWNER, async () => (await db.query<{ id: string }>(`select public.create_business('Compare Realty') as id`)).rows[0]!.id);
  listing = await as(db, OWNER, async () =>
    (
      await db.query<{ id: string }>(
        `insert into public.properties (business_id, created_by, name, type, location, price_minor, floor_area_sqm, lot_area_sqm, bedrooms, bathrooms)
         values ($1, $2, 'House in Pasig', 'house_and_lot', 'Pasig', 450000000, 120.5, 150, 3, 2) returning id`,
        [biz, OWNER],
      )
    ).rows[0]!.id,
  );
});

describe("a listing's size and rooms", () => {
  it("are saved with the listing, and are optional", async () => {
    const { rows } = await as(db, OWNER, () => db.query<Record<string, unknown>>(`select floor_area_sqm, lot_area_sqm, bedrooms, bathrooms from public.properties where id = $1`, [listing]));
    expect(rows[0]).toMatchObject({ bedrooms: 3, bathrooms: 2 });
    expect(Number(rows[0]!.floor_area_sqm)).toBe(120.5);
    expect(Number(rows[0]!.lot_area_sqm)).toBe(150);
    const bare = await as(db, OWNER, () =>
      db.query<{ floor_area_sqm: unknown }>(`insert into public.properties (business_id, created_by, name, type, location, price_minor) values ($1, $2, 'Lot', 'lot', 'Pasig', 100000000) returning floor_area_sqm`, [biz, OWNER]),
    );
    expect(bare.rows[0]!.floor_area_sqm).toBeNull();
  });

  it("refuse numbers that make no sense", async () => {
    const set = (col: string, v: number) => as(db, OWNER, () => db.query(`update public.properties set ${col} = $1 where id = $2`, [v, listing]));
    await expect(set("floor_area_sqm", 0)).rejects.toThrow(/check constraint/);
    await expect(set("lot_area_sqm", -5)).rejects.toThrow(/check constraint/);
    await expect(set("bedrooms", 99)).rejects.toThrow(/check constraint/);
    await expect(set("bathrooms", -1)).rejects.toThrow(/check constraint/);
  });

  it("stay closed to other businesses", async () => {
    const seen = await as(db, RIVAL, () => db.query(`select floor_area_sqm from public.properties where id = $1`, [listing]));
    expect(seen.rows).toHaveLength(0);
  });
});

describe("price checks by plan", () => {
  it("come with Basic (2), Pro (5) and Agency (20), not Free", async () => {
    const { rows } = await db.query<{ code: string; limit: number }>(
      `select p.code, e."limit" from public.plan_entitlements e join public.plans p on p.id = e.plan_id where e.feature_key = 'ai_price_checks' and p.code in ('free', 'basic', 'pro', 'agency') order by e."limit"`,
    );
    expect(rows).toEqual([
      { code: "basic", limit: 2 },
      { code: "pro", limit: 5 },
      { code: "agency", limit: 20 },
    ]);
  });
});

describe("price checks past the month's allowance", () => {
  it("are server-only", async () => {
    await expect(as(db, OWNER, () => start(2, 0))).rejects.toThrow(/permission denied/);
    await expect(as(db, OWNER, () => finish("00000000-0000-0000-0000-000000000000"))).rejects.toThrow(/permission denied/);
    await expect(as(db, OWNER, () => db.query(`select public.record_ai_use($1, 'price_check', 50)`, [biz]))).rejects.toThrow(/permission denied/);
    expect(await start(2, 0, RIVAL)).toBeNull();
    await expect(start(2, 500)).rejects.toThrow(/not a valid price check/);
  });

  it("the month's checks are on the plan and take no credits", async () => {
    const a = (await start(2, 50))!;
    const b = (await start(2, 50))!;
    expect(await check(a)).toEqual({ credits: 0, done: false });
    expect(await finish(a)).toBe(0);
    expect(await finish(b)).toBe(0);
    expect(await check(a)).toEqual({ credits: 0, done: true });
    // A check can be finished once.
    expect(await finish(a)).toBe(-1);
  });

  it("then a check needs credits: none without them", async () => {
    expect(await start(2, 0)).toBeNull();
    expect(await start(2, 50)).toBeNull();
  });

  it("takes the credits only when the check gets a result", async () => {
    await db.query(`insert into public.ai_credit_lots (business_id, credits, remaining, expires_at) values ($1, 1000, 120, now() + interval '30 days')`, [biz]);
    const paid = (await start(2, 50))!;
    expect(paid).toBeTruthy();
    expect((await check(paid)).credits).toBe(50);
    // Nothing is taken while it runs.
    expect(await balance()).toBe(120);
    expect(await finish(paid)).toBe(50);
    expect(await balance()).toBe(70);
    const { rows } = await db.query<{ feature: string; credits: number }>(`select feature, credits from public.ai_uses where business_id = $1`, [biz]);
    expect(rows).toEqual([{ feature: "price_check", credits: 50 }]);
  });

  it("a check that found nothing is deleted and costs nothing", async () => {
    const failed = (await start(2, 50))!;
    await db.query(`delete from public.price_checks where id = $1`, [failed]);
    expect(await balance()).toBe(70);
  });

  it("two checks at once can't share the same credits", async () => {
    const first = (await start(2, 50))!;
    // 70 credits, 50 held by the check still running: not enough for another.
    expect(await start(2, 50)).toBeNull();
    expect(await finish(first)).toBe(50);
    expect(await balance()).toBe(20);
    expect(await start(2, 50)).toBeNull();
  });

  it("paid checks don't use up next month's or the plan's count", async () => {
    // Still exactly two on the plan this month, however many were paid for.
    const { rows } = await db.query<{ on_plan: number; paid: number }>(
      `select count(*) filter (where credits = 0)::int as on_plan, count(*) filter (where credits > 0)::int as paid from public.price_checks where business_id = $1`,
      [biz],
    );
    expect(rows[0]).toEqual({ on_plan: 2, paid: 2 });
    // A bigger plan makes room again without credits.
    expect(await start(5, 0)).toBeTruthy();
  });

  it("keeps the report when the credits were spent elsewhere in the meantime", async () => {
    await db.query(`update public.ai_credit_lots set remaining = 60 where business_id = $1`, [biz]);
    const id = (await start(3, 50))!;
    await db.query(`select public.record_ai_use($1, 'reply', 30)`, [biz]);
    expect(await finish(id)).toBe(0);
    expect(await check(id)).toEqual({ credits: 0, done: true });
    expect(await balance()).toBe(30);
  });

  it("the earlier way of starting a check still works while the new app rolls out", async () => {
    const { rows } = await db.query<{ id: string | null }>(`select public.price_check_start($1, $2, null, $3, '{"location":"Pasig"}'::jsonb) as id`, [biz, OWNER, listing]);
    expect(rows[0]!.id).toBeTruthy();
  });
});
