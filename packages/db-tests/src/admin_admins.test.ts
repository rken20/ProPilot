/**
 * Adding and removing app admins: only the app owner, only from the server.
 * Nobody can make themselves an admin or the owner, and the owner can't be
 * demoted.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, freshDb } from "./harness";

const OWNER = "00000000-0000-0000-0000-00000000a0a1";
const HELPER = "00000000-0000-0000-0000-00000000a0a2";
const SELLER = "00000000-0000-0000-0000-00000000a0a3";
const BLOCKED = "00000000-0000-0000-0000-00000000a0a4";

let db: PGlite;

const setAdmin = (user: string, on: boolean, by = OWNER) => db.query(`select public.admin_set_admin($1, $2, $3)`, [user, on, by]);
const flags = (user: string) =>
  db.query<{ is_superadmin: boolean; is_app_owner: boolean }>(`select is_superadmin, is_app_owner from public.profiles where id = $1`, [user]).then((r) => r.rows[0]!);

beforeAll(async () => {
  db = await freshDb();
  await db.exec(`
    insert into auth.users (id, email, raw_user_meta_data) values
      ('${OWNER}', 'owner@example.test', '{"full_name":"App Owner"}'),
      ('${HELPER}', 'helper@example.test', '{"full_name":"Helen Helper"}'),
      ('${SELLER}', 'seller@example.test', '{"full_name":"Sam Seller"}'),
      ('${BLOCKED}', 'blocked@example.test', '{"full_name":"Bo Blocked"}');
    update public.profiles set is_superadmin = true, is_app_owner = true where id = '${OWNER}';
    update public.profiles set status = 'suspended' where id = '${BLOCKED}';
  `);
});

describe("the app owner", () => {
  it("is at most one person, and always an admin", async () => {
    await expect(db.query(`update public.profiles set is_app_owner = true where id = $1`, [SELLER])).rejects.toThrow(/profiles_owner_is_admin/);
    await expect(db.query(`update public.profiles set is_app_owner = true, is_superadmin = true where id = $1`, [SELLER])).rejects.toThrow(/profiles_one_app_owner/);
    await expect(db.query(`update public.profiles set is_superadmin = false where id = $1`, [OWNER])).rejects.toThrow(/profiles_owner_is_admin/);
  });

  it("can't be claimed by someone editing their own profile", async () => {
    for (const set of [`is_app_owner = true, is_superadmin = true`, `is_superadmin = true`]) {
      await expect(as(db, SELLER, () => db.query(`update public.profiles set ${set} where id = $1`, [SELLER]))).rejects.toThrow(/row-level security|profiles_/);
    }
    expect(await flags(SELLER)).toEqual({ is_superadmin: false, is_app_owner: false });
    // Ordinary edits to their own profile still work.
    await as(db, SELLER, () => db.query(`update public.profiles set full_name = 'Sam S.' where id = $1`, [SELLER]));
    await as(db, OWNER, () => db.query(`update public.profiles set full_name = 'The Owner' where id = $1`, [OWNER]));
    expect(await flags(OWNER)).toEqual({ is_superadmin: true, is_app_owner: true });
  });
});

describe("adding and removing admins", () => {
  it("runs only on the server", async () => {
    await expect(as(db, OWNER, () => setAdmin(HELPER, true))).rejects.toThrow(/permission denied/);
    expect((await flags(HELPER)).is_superadmin).toBe(false);
  });

  it("is the owner's alone: an admin they added can't add or remove admins", async () => {
    await setAdmin(HELPER, true);
    expect(await flags(HELPER)).toEqual({ is_superadmin: true, is_app_owner: false });
    await expect(setAdmin(SELLER, true, HELPER)).rejects.toThrow(/only the app owner/);
    await expect(setAdmin(OWNER, false, HELPER)).rejects.toThrow(/only the app owner/);
    await expect(setAdmin(SELLER, true, SELLER)).rejects.toThrow(/only the app owner/);
    expect((await flags(SELLER)).is_superadmin).toBe(false);
    const log = await db.query(`select action, target_id from public.audit_logs where action like 'admin.admin.%' order by id`);
    expect(log.rows).toEqual([{ action: "admin.admin.add", target_id: HELPER }]);
  });

  it("gives the new admin the admin screens' data, and takes it back", async () => {
    await expect(db.query(`select public.admin_counts($1)`, [HELPER])).resolves.toBeTruthy();
    await setAdmin(HELPER, false);
    expect((await flags(HELPER)).is_superadmin).toBe(false);
    await expect(db.query(`select public.admin_counts($1)`, [HELPER])).rejects.toThrow(/only a super admin/);
    const log = await db.query(`select action from public.audit_logs where action like 'admin.admin.%' order by id`);
    expect(log.rows.map((r) => (r as { action: string }).action)).toEqual(["admin.admin.add", "admin.admin.remove"]);
  });

  it("won't change the owner, a restricted account or someone who isn't there", async () => {
    await expect(setAdmin(OWNER, false)).rejects.toThrow(/your own admin access/);
    await expect(setAdmin(BLOCKED, true)).rejects.toThrow(/lift the restriction/);
    await expect(setAdmin("00000000-0000-0000-0000-00000000dead", true)).rejects.toThrow(/account not found/);
    expect(await flags(OWNER)).toEqual({ is_superadmin: true, is_app_owner: true });
  });

  it("does nothing, and logs nothing, when nothing changes", async () => {
    const before = await db.query(`select count(*)::int as n from public.audit_logs`);
    await setAdmin(SELLER, false);
    const after = await db.query(`select count(*)::int as n from public.audit_logs`);
    expect(after.rows).toEqual(before.rows);
  });
});

describe("the migration's first owner", () => {
  it("is the one super admin there was, and nobody when there were none", async () => {
    const fresh = await freshDb();
    expect((await fresh.query(`select 1 from public.profiles where is_app_owner`)).rows).toHaveLength(0);
    await fresh.exec(`
      insert into auth.users (id, email) values ('${OWNER}', 'owner@example.test'), ('${SELLER}', 'seller@example.test');
      update public.profiles set is_superadmin = true where id = '${OWNER}';
      update public.profiles set is_app_owner = true
      where is_superadmin and (select count(*) from public.profiles where is_superadmin) = 1
        and not exists (select 1 from public.profiles where is_app_owner);
    `);
    const { rows } = await fresh.query<{ id: string }>(`select id from public.profiles where is_app_owner`);
    expect(rows).toEqual([{ id: OWNER }]);
  });
});
