/**
 * The in-app tour remembers what each person has seen on their own profile.
 * They can mark their own tours, nobody else's, and only within the size limit.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, freshDb } from "./harness";

const ANA = "00000000-0000-0000-0000-0000000070a1";
const BEN = "00000000-0000-0000-0000-0000000070a2";
let db: PGlite;

const seen = (id: string) => db.query<{ tours_seen: string[] }>(`select tours_seen from public.profiles where id = $1`, [id]).then((r) => r.rows[0]!.tours_seen);

beforeAll(async () => {
  db = await freshDb();
  await db.exec(`
    insert into auth.users (id, email, raw_user_meta_data) values
      ('${ANA}', 'ana@example.test', '{"full_name":"Ana"}'),
      ('${BEN}', 'ben@example.test', '{"full_name":"Ben"}');
  `);
});

describe("tours seen", () => {
  it("starts empty", async () => {
    expect(await seen(ANA)).toEqual([]);
  });

  it("lets a person mark their own tours", async () => {
    await as(db, ANA, () => db.query(`update public.profiles set tours_seen = array['welcome', 'pro'] where id = $1`, [ANA]));
    expect(await seen(ANA)).toEqual(["welcome", "pro"]);
  });

  it("doesn't let anyone change someone else's", async () => {
    const r = await as(db, ANA, () => db.query(`update public.profiles set tours_seen = array['welcome'] where id = $1 returning 1`, [BEN]));
    expect(r.rows).toHaveLength(0);
    expect(await seen(BEN)).toEqual([]);
  });

  it("keeps the list small", async () => {
    await expect(
      as(db, ANA, () => db.query(`update public.profiles set tours_seen = array_fill('x'::text, array[31]) where id = $1`, [ANA])),
    ).rejects.toThrow(/check constraint/);
  });
});
