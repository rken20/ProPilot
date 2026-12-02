/**
 * Seller verification by upload: sellers see their own requests and nothing
 * else, nobody writes them with their own session, documents sit in a private
 * bucket, and only a super admin, from the server, decides.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, freshDb } from "./harness";

const ADMIN = "00000000-0000-0000-0000-0000000f0dee";
const OWNER = "00000000-0000-0000-0000-0000000f00a1";
const AGENT = "00000000-0000-0000-0000-0000000f00a2";
const OTHER = "00000000-0000-0000-0000-0000000f00b1";

let db: PGlite;
let biz: string;
let otherBiz: string;

const business = (user: string, name: string) => as(db, user, async () => (await db.query<{ id: string }>(`select public.create_business($1) as id`, [name])).rows[0]!.id);
const FILES = `'[{"kind":"gov_id","path":"x/y/gov_id.jpg","mime":"image/jpeg","size":1000},{"kind":"ownership","path":"x/y/ownership.pdf","mime":"application/pdf","size":2000}]'::jsonb`;
/** What the server does, with no signed-in user: open a request and send it. */
const openRequest = async (b: string, status = "pending") =>
  (
    await db.query<{ id: string }>(
      `insert into public.verification_requests (business_id, capacity, files, status, consent_at, submitted_by, submitted_at)
       values ($1, 'owner', ${FILES}, $2, case when $2 = 'uploading' then null else now() end, $3, now()) returning id`,
      [b, status, OWNER],
    )
  ).rows[0]!.id;
const review = (id: string, approve: boolean, text: string | null, by = ADMIN) =>
  db.query<{ b: string }>(`select public.admin_review_verification($1, $2, $3, $4) as b`, [id, approve, text, by]).then((r) => r.rows[0]!.b);
const statusOf = (id: string) => db.query<{ status: string; reject_reason: string | null }>(`select status, reject_reason from public.verification_requests where id = $1`, [id]).then((r) => r.rows[0]!);
const verified = (b: string) => db.query(`select note from public.seller_verifications where business_id = $1`, [b]).then((r) => r.rows[0] as { note: string } | undefined);

beforeAll(async () => {
  db = await freshDb();
  await db.exec(`
    insert into auth.users (id, email, raw_user_meta_data) values
      ('${ADMIN}', 'admin@example.test', '{"full_name":"App Admin"}'),
      ('${OWNER}', 'owner@example.test', '{"full_name":"Olivia Owner"}'),
      ('${AGENT}', 'agent@example.test', '{"full_name":"Andy Agent"}'),
      ('${OTHER}', 'other@example.test', '{"full_name":"Oscar Other"}');
  `);
  await db.query(`update public.profiles set is_superadmin = true where id = $1`, [ADMIN]);
  biz = await business(OWNER, "Owner Realty (test)");
  otherBiz = await business(OTHER, "Other Homes (test)");
  await db.query(`insert into public.business_members (business_id, user_id, role, status) values ($1, $2, 'agent', 'active')`, [biz, AGENT]);
});

describe("the bucket", () => {
  it("is private, takes images and PDFs up to 10 MB, and has no storage policies", async () => {
    const { rows } = await db.query<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
      `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'verification-docs'`,
    );
    expect(rows[0]).toMatchObject({ public: false, allowed_mime_types: ["image/jpeg", "image/png", "image/webp", "application/pdf"] });
    expect(Number(rows[0]!.file_size_limit)).toBe(10485760);
    const policies = await db.query(`select 1 from pg_policies where schemaname = 'storage' and qual::text like '%verification-docs%'`);
    expect(policies.rows).toHaveLength(0);
  });
});

describe("the requests", () => {
  it("are seen by the business's owner and super admins, not its agents or other businesses", async () => {
    const id = await openRequest(biz);
    const sees = (user: string) => as(db, user, () => db.query(`select id from public.verification_requests where id = $1`, [id])).then((r) => r.rows.length);
    expect(await sees(OWNER)).toBe(1);
    expect(await sees(ADMIN)).toBe(1);
    expect(await sees(AGENT)).toBe(0);
    expect(await sees(OTHER)).toBe(0);
    await review(id, false, "The ID photo is blurry. Please send a clearer one.");
  });

  it("can't be written with a seller's own session", async () => {
    await expect(
      as(db, OWNER, () => db.query(`insert into public.verification_requests (business_id, capacity) values ($1, 'owner')`, [biz])),
    ).rejects.toThrow(/row-level security/);
    const id = await openRequest(otherBiz);
    const changed = await as(db, OTHER, () => db.query(`update public.verification_requests set status = 'approved' where id = $1`, [id]));
    expect(changed.affectedRows ?? 0).toBe(0);
    expect((await statusOf(id)).status).toBe("pending");
    await review(id, false, "Not now (test).");
  });

  it("are one open at a time per business, and an agent's names their broker", async () => {
    const id = await openRequest(biz);
    await expect(openRequest(biz)).rejects.toThrow(/verification_requests_one_open/);
    await expect(
      db.query(`insert into public.verification_requests (business_id, capacity, status, consent_at) values ($1, 'agent', 'withdrawn', now())`, [otherBiz]),
    ).rejects.toThrow(/check/);
    await expect(db.query(`insert into public.verification_requests (business_id, capacity, status) values ($1, 'owner', 'pending')`, [otherBiz])).rejects.toThrow(/check/);
    await review(id, false, "Wrong document (test).");
  });
});

describe("the admin's decision", () => {
  it("runs only on the server and only for a super admin", async () => {
    const id = await openRequest(biz);
    await expect(as(db, ADMIN, () => review(id, true, "Seen"))).rejects.toThrow(/permission denied/);
    await expect(review(id, true, "Seen", OWNER)).rejects.toThrow(/only a super admin/);
    expect((await statusOf(id)).status).toBe("pending");
    await review(id, false, "Cleanup (test).");
  });

  it("approves with a note and marks the seller verified", async () => {
    const id = await openRequest(biz);
    await expect(review(id, true, "  ")).rejects.toThrow(/note what you checked/);
    expect(await review(id, true, "Government ID and TCT checked, names match")).toBe(biz);
    expect((await statusOf(id)).status).toBe("approved");
    expect(await verified(biz)).toEqual({ note: "Government ID and TCT checked, names match" });
    await expect(review(id, false, "Again")).rejects.toThrow(/no longer waiting/);
    const log = await db.query(`select action from public.audit_logs where target_id = $1 order by created_at desc limit 1`, [biz]);
    expect(log.rows[0]).toEqual({ action: "admin.seller.verify" });
  });

  it("rejects with a reason the seller can read, and verifies nobody", async () => {
    const id = await openRequest(otherBiz);
    await expect(review(id, false, null)).rejects.toThrow(/say why/);
    await review(id, false, "The tax declaration is for another lot.");
    expect(await statusOf(id)).toEqual({ status: "rejected", reject_reason: "The tax declaration is for another lot." });
    expect(await verified(otherBiz)).toBeUndefined();
    const seen = await as(db, OTHER, () => db.query<{ reject_reason: string }>(`select reject_reason from public.verification_requests where id = $1`, [id]));
    expect(seen.rows[0]!.reject_reason).toBe("The tax declaration is for another lot.");
  });

  it("won't decide on a request whose files are still uploading", async () => {
    const id = await openRequest(otherBiz, "uploading");
    await expect(review(id, true, "Seen")).rejects.toThrow(/no longer waiting/);
  });
});
