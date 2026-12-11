/**
 * Terms acceptance, the error log, support requests and the API usage counter
 * (11 Dec 2026).
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, freshDb } from "./harness";

const OWNER = "00000000-0000-0000-0000-0000000092a1";
const OTHER = "00000000-0000-0000-0000-0000000092a2";
const AGREED = "00000000-0000-0000-0000-0000000092a3";
const NOBODY = "00000000-0000-0000-0000-000000000000";
let db: PGlite;
let biz: string;

beforeAll(async () => {
  db = await freshDb();
  await db.exec(`
    insert into auth.users (id, email, raw_user_meta_data) values
      ('${OWNER}', 'owner@example.test', '{"full_name":"Owner"}'),
      ('${OTHER}', 'other@example.test', '{"full_name":"Other"}'),
      ('${AGREED}', 'agreed@example.test', '{"full_name":"Agreed","terms_version":"2026-12-11"}');
  `);
  biz = await as(db, OWNER, async () => (await db.query<{ id: string }>(`select public.create_business('Support Realty') as id`)).rows[0]!.id);
});

describe("agreeing to the terms", () => {
  const terms = (id: string) =>
    db.query<{ terms_version: string | null; at: boolean }>(`select terms_version, terms_accepted_at is not null as at from public.profiles where id = $1`, [id]).then((r) => r.rows[0]!);

  it("is recorded with a new account when the box was ticked at sign-up", async () => {
    expect(await terms(AGREED)).toEqual({ terms_version: "2026-12-11", at: true });
    expect(await terms(OWNER)).toEqual({ terms_version: null, at: false });
  });

  it("ignores anything at sign-up that isn't a version", async () => {
    await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000092a4', 'odd@example.test', '{"terms_version":"yes please"}')`);
    expect(await terms("00000000-0000-0000-0000-0000000092a4")).toEqual({ terms_version: null, at: false });
  });

  it("is recorded for the signed-in person, and only for them", async () => {
    await as(db, OWNER, () => db.query(`select public.accept_terms('2026-12-11')`));
    expect(await terms(OWNER)).toEqual({ terms_version: "2026-12-11", at: true });
    expect(await terms(OTHER)).toEqual({ terms_version: null, at: false });
  });

  it("refuses a made-up version or nobody signed in", async () => {
    await expect(as(db, OTHER, () => db.query(`select public.accept_terms('latest')`))).rejects.toThrow(/not a version/);
    await expect(db.query(`select public.accept_terms('2026-12-11')`)).rejects.toThrow(/not signed in/);
  });
});

describe("the error log", () => {
  const log = (source: string, digest: string | null, message: string, path: string | null, user: string | null = null, business: string | null = null) =>
    db.query<{ ref: string }>(`select public.log_app_error($1, $2, $3, $4, null, $5, $6) as ref`, [source, digest, message, path, user, business]).then((r) => r.rows[0]!.ref);

  it("is closed to people: no reading, no writing, no calling", async () => {
    await db.query(`select public.log_app_error('server', '000', 'seed', '/app', null, null, null)`);
    expect((await as(db, OWNER, () => db.query(`select * from public.app_errors`))).rows).toHaveLength(0);
    await expect(as(db, OWNER, () => db.query(`insert into public.app_errors (ref, source, message) values ('MH-000000', 'client', 'x')`))).rejects.toThrow(/row-level security/);
    await as(db, OWNER, () => db.query(`delete from public.app_errors`));
    expect((await db.query(`select 1 from public.app_errors`)).rows).toHaveLength(1);
    await expect(as(db, OWNER, () => log("client", null, "x", "/app"))).rejects.toThrow(/permission denied/);
  });

  it("gives each error a reference a person can quote", async () => {
    const ref = await log("server", "111", "column does not exist", "/app/leads");
    expect(ref).toMatch(/^MH-[0-9A-F]{6}$/);
  });

  it("joins the screen the person saw to the server's record, and counts repeats", async () => {
    const server = await log("server", "222", "relation missing", "/app/inbox");
    // The browser reports the same digest: the same record, now with the account on it.
    const client = await log("client", "222", "An error occurred in the Server Components render.", "/app/inbox", OWNER, biz);
    expect(client).toBe(server);
    const { rows } = await db.query<{ times: number; message: string; user_id: string; business_id: string }>(`select times, message, user_id, business_id from public.app_errors where ref = $1`, [server]);
    expect(rows[0]).toEqual({ times: 2, message: "relation missing", user_id: OWNER, business_id: biz });
  });

  it("counts the same browser error on the same page once an hour", async () => {
    const a = await log("client", null, "x is not a function", "/app/video");
    const b = await log("client", null, "x is not a function", "/app/video");
    const elsewhere = await log("client", null, "x is not a function", "/app/leads");
    expect(b).toBe(a);
    expect(elsewhere).not.toBe(a);
  });

  it("drops an account or business that doesn't exist, and trims long text", async () => {
    const ref = await log("client", null, "y".repeat(5000), "/p".repeat(400), NOBODY, NOBODY);
    const { rows } = await db.query<{ len: number; path_len: number; user_id: string | null; business_id: string | null }>(
      `select char_length(message) as len, char_length(path) as path_len, user_id, business_id from public.app_errors where ref = $1`,
      [ref],
    );
    expect(rows[0]).toEqual({ len: 1000, path_len: 300, user_id: null, business_id: null });
  });

  it("forgets errors after 90 days", async () => {
    await db.query(`update public.app_errors set created_at = now() - interval '91 days' where digest = '111'`);
    await log("server", "333", "another", "/app");
    const { rows } = await db.query(`select 1 from public.app_errors where digest = '111'`);
    expect(rows).toHaveLength(0);
  });
});

describe("support requests", () => {
  const file = (who: string, business: string | null, message = "The inbox won't open on my phone.", category = "bug", errorRef: string | null = null) =>
    as(db, who, () => db.query<{ ref: string }>(`select public.support_request_create($1, $2, $3, '/app/inbox', $4) as ref`, [business, category, message, errorRef]).then((r) => r.rows[0]!.ref));

  it("are filed by the signed-in person and get a reference", async () => {
    const ref = await file(OWNER, biz, undefined, "bug", "MH-7A2F9C");
    expect(ref).toMatch(/^SR-[0-9A-F]{6}$/);
    const { rows } = await db.query<Record<string, unknown>>(`select user_id, business_id, category, page, error_ref, status from public.support_requests where ref = $1`, [ref]);
    expect(rows[0]).toEqual({ user_id: OWNER, business_id: biz, category: "bug", page: "/app/inbox", error_ref: "MH-7A2F9C", status: "open" });
  });

  it("can't be filed under someone else's business or with a made-up error reference", async () => {
    const ref = await file(OTHER, biz, "I can't sign in to my account.", "account", "<script>");
    const { rows } = await db.query<{ business_id: string | null; error_ref: string | null }>(`select business_id, error_ref from public.support_requests where ref = $1`, [ref]);
    expect(rows[0]).toEqual({ business_id: null, error_ref: null });
  });

  it("need a real message, a known category and someone signed in", async () => {
    await expect(file(OWNER, biz, "hi")).rejects.toThrow(/not a valid support request/);
    await expect(file(OWNER, biz, "z".repeat(2001))).rejects.toThrow(/not a valid support request/);
    await expect(file(OWNER, biz, "Something is wrong here.", "spam")).rejects.toThrow(/not a valid support request/);
    await expect(db.query(`select public.support_request_create(null, 'bug', 'Something is wrong here.', null, null)`)).rejects.toThrow(/not signed in/);
  });

  it("show a person their own requests only, without the admin's note", async () => {
    await db.query(`update public.support_requests set admin_note = 'Called the client.' where user_id = $1`, [OWNER]);
    const mine = await as(db, OWNER, () => db.query<Record<string, unknown>>(`select * from public.my_support_requests()`));
    expect(mine.rows).toHaveLength(1);
    expect(mine.rows[0]).toMatchObject({ category: "bug", status: "open" });
    expect(mine.rows[0]).not.toHaveProperty("admin_note");
    // The table itself is closed: nothing to read, change or add directly.
    expect((await as(db, OWNER, () => db.query(`select * from public.support_requests`))).rows).toHaveLength(0);
    await as(db, OWNER, () => db.query(`update public.support_requests set status = 'resolved'`));
    expect((await db.query(`select 1 from public.support_requests where status = 'resolved'`)).rows).toHaveLength(0);
    await expect(as(db, OWNER, () => db.query(`insert into public.support_requests (ref, user_id, category, message) values ('SR-000000', $1, 'bug', 'direct insert')`, [OWNER]))).rejects.toThrow(/row-level security/);
  });

  it("are forgotten after 24 months", async () => {
    await db.query(`insert into public.support_requests (ref, user_id, category, message, created_at) values ('SR-0LD000', $1, 'other', 'An old request.', now() - interval '25 months')`, [OTHER]);
    await file(OTHER, null, "A new request, which clears out the old ones.");
    expect((await db.query(`select 1 from public.support_requests where ref = 'SR-0LD000'`)).rows).toHaveLength(0);
  });

  it("stop at five a day for each person", async () => {
    for (let i = 0; i < 4; i++) await file(OWNER, biz, `Problem number ${i + 2} today.`);
    await expect(file(OWNER, biz, "A sixth problem today.")).rejects.toThrow(/too many support requests today/);
    // Someone else can still file.
    expect(await file(OTHER, null, "A different person's problem.")).toMatch(/^SR-/);
  });
});

describe("the API usage counter", () => {
  const record = (feature: string, business: string | null, n: { calls?: number; errors?: number; input?: number; output?: number; searches?: number; problem?: string | null; provider?: string; model?: string }) =>
    db.query(`select public.record_api_use($1, $2, $3, $4, $5, $6, $7, $8, 0, 0, $9, $10)`, [
      n.provider ?? "anthropic", n.model ?? "claude-haiku-5-5", feature, business, n.calls ?? 1, n.errors ?? 0, n.input ?? 0, n.output ?? 0, n.searches ?? 0, n.problem ?? null,
    ]);
  const by = (how: string) =>
    db
      .query<Record<string, unknown>>(`select * from public.api_usage_by(null, null, $1) order by provider, key`, [how])
      .then((r) => r.rows.map((x) => ({ provider: String(x.provider), key: String(x.key), calls: Number(x.calls), input_tokens: Number(x.input_tokens), output_tokens: Number(x.output_tokens), web_searches: Number(x.web_searches) })));

  it("is closed to people", async () => {
    await expect(as(db, OWNER, () => record("reply", biz, {}))).rejects.toThrow(/permission denied/);
    await expect(as(db, OWNER, () => by("feature"))).rejects.toThrow(/permission denied/);
    await db.query(`insert into public.api_budgets (provider, balance_usd, balance_at) values ('resend', 10, now())`);
    await db.query(`select public.record_api_use('resend', '', 'seed', null, 1, 0, 0, 0, 0, 0, 0, null)`);
    expect((await as(db, OWNER, () => db.query(`select * from public.api_usage`))).rows).toHaveLength(0);
    expect((await as(db, OWNER, () => db.query(`select * from public.api_budgets`))).rows).toHaveLength(0);
    await as(db, OWNER, () => db.query(`update public.api_budgets set balance_usd = 999`));
    expect(Number((await db.query<{ balance_usd: string }>(`select balance_usd from public.api_budgets where provider = 'resend'`)).rows[0]!.balance_usd)).toBe(10);
    await expect(as(db, OWNER, () => db.query(`insert into public.api_usage (day, provider, feature) values (current_date, 'anthropic', 'free')`))).rejects.toThrow(/row-level security/);
    await db.exec(`delete from public.api_usage; delete from public.api_budgets`);
  });

  it("adds up calls and tokens by feature, business and day", async () => {
    await record("reply", biz, { input: 2000, output: 400 });
    await record("reply", biz, { input: 1000, output: 100 });
    await record("price_check", biz, { input: 40000, output: 2500, searches: 5 });
    await record("qualifier", null, { input: 1800, output: 600 });
    await record("alert", biz, { provider: "resend", model: "" });

    const features = await by("feature");
    expect(features.find((r) => r.key === "reply")).toMatchObject({ calls: 2, input_tokens: 3000, output_tokens: 500 });
    expect(features.find((r) => r.key === "price_check")).toMatchObject({ calls: 1, web_searches: 5 });
    expect(features.find((r) => r.provider === "resend")).toMatchObject({ key: "alert", calls: 1 });

    const businesses = await by("business");
    expect(businesses.find((r) => r.key === biz && r.provider === "anthropic")).toMatchObject({ calls: 3, input_tokens: 43000 });
    expect(businesses.find((r) => r.key === NOBODY)).toMatchObject({ calls: 1 });

    expect((await by("all")).find((r) => r.provider === "anthropic")).toMatchObject({ calls: 4, input_tokens: 44800, output_tokens: 3600 });
    expect(await by("day")).toHaveLength(2);
    await expect(by("password")).rejects.toThrow(/not a way to group/);
  });

  it("remembers that the service is refusing calls, until a call works again", async () => {
    const problem = () => db.query<{ problem: string | null; since: boolean }>(`select problem, problem_since is not null as since from public.api_budgets where provider = 'anthropic'`).then((r) => r.rows[0]);
    await record("reply", biz, { calls: 1, errors: 1, problem: "credit" });
    expect(await problem()).toEqual({ problem: "credit", since: true });
    const { rows: first } = await db.query<{ t: string }>(`select problem_since::text as t from public.api_budgets where provider = 'anthropic'`);
    // The same problem again keeps the time it started.
    await record("ask", biz, { calls: 1, errors: 1, problem: "credit" });
    const { rows: second } = await db.query<{ t: string }>(`select problem_since::text as t from public.api_budgets where provider = 'anthropic'`);
    expect(second[0]!.t).toBe(first[0]!.t);
    // An ordinary failure (the service was busy) doesn't clear it; a call that works does.
    await record("ask", biz, { calls: 1, errors: 1 });
    expect((await problem())!.problem).toBe("credit");
    await record("ask", biz, { calls: 1 });
    expect(await problem()).toEqual({ problem: null, since: false });
    const { rows } = await db.query<{ errors: string }>(`select sum(errors)::text as errors from public.api_usage where provider = 'anthropic'`);
    // (The two refused calls and the busy one.)
    expect(rows[0]!.errors).toBe("3");
  });
});
