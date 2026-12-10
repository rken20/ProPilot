/**
 * The fixes from the security check of 10 Dec 2026:
 *  - the email on a profile can't be changed away from the sign-in email;
 *  - the plan's team size holds even for requests made straight to the database;
 *  - a match-email sign-up remembers the chat it came from.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, freshDb } from "./harness";

const OWNER = "00000000-0000-0000-0000-0000000090a1";
const ANN = "00000000-0000-0000-0000-0000000090a2";
const BOB = "00000000-0000-0000-0000-0000000090a3";
const CY = "00000000-0000-0000-0000-0000000090a4";
let db: PGlite;
let biz: string;

const hash = (token: string) => `encode(sha256(convert_to('${token}', 'UTF8')), 'hex')`;
const invite = (email: string, token: string, by = OWNER) =>
  as(db, by, () =>
    db.query(`insert into public.invitations (business_id, email, role, token_hash, invited_by) values ($1, $2, 'agent', ${hash(token)}, $3)`, [biz, email, by]),
  );
const setPlan = (code: string, ends = "now() + interval '30 days'") =>
  db.query(
    `insert into public.subscriptions (business_id, plan_id, current_period_start, current_period_end)
     select $1, id, now() - interval '60 days', ${ends} from public.plans where code = $2
     on conflict (business_id) do update set plan_id = excluded.plan_id, current_period_end = excluded.current_period_end`,
    [biz, code],
  );
const activeMembers = () =>
  db.query<{ n: number }>(`select count(*)::int as n from public.business_members where business_id = $1 and status = 'active'`, [biz]).then((r) => r.rows[0]!.n);

beforeAll(async () => {
  db = await freshDb();
  await db.exec(`
    insert into auth.users (id, email, raw_user_meta_data) values
      ('${OWNER}', 'owner@example.test', '{"full_name":"Owner"}'),
      ('${ANN}', 'ann@example.test', '{"full_name":"Ann"}'),
      ('${BOB}', 'bob@example.test', '{"full_name":"Bob"}'),
      ('${CY}', 'cy@example.test', '{"full_name":"Cy"}');
  `);
  biz = await as(db, OWNER, async () => (await db.query<{ id: string }>(`select public.create_business('Seat Test Realty') as id`)).rows[0]!.id);
});

describe("the email on a profile", () => {
  const email = (id: string) => db.query<{ email: string }>(`select email from public.profiles where id = $1`, [id]).then((r) => r.rows[0]!.email);

  it("can't be pointed at someone else's address by its owner", async () => {
    await as(db, ANN, () => db.query(`update public.profiles set email = 'victim@example.test', full_name = 'Ann B.' where id = $1`, [ANN]));
    expect(await email(ANN)).toBe("ann@example.test");
    // The rest of the update still goes through.
    const { rows } = await db.query<{ full_name: string }>(`select full_name from public.profiles where id = $1`, [ANN]);
    expect(rows[0]!.full_name).toBe("Ann B.");
  });

  it("isn't changed by the server either, unless the sign-in email changed", async () => {
    await db.query(`update public.profiles set email = 'other@example.test' where id = $1`, [ANN]);
    expect(await email(ANN)).toBe("ann@example.test");
  });

  it("follows a real change of the sign-in email", async () => {
    await db.query(`update auth.users set email = 'ann.new@example.test' where id = $1`, [ANN]);
    expect(await email(ANN)).toBe("ann.new@example.test");
    await db.query(`update auth.users set email = 'ann@example.test' where id = $1`, [ANN]);
  });
});

describe("team size", () => {
  it("on Free, the owner can't invite anyone, even straight through the database", async () => {
    await expect(invite("ann@example.test", "t-free")).rejects.toThrow(/team is full for its plan/);
  });

  it("on Basic (2 people), one invitation fits and a second doesn't", async () => {
    await setPlan("basic");
    await invite("ann@example.test", "t-ann");
    await expect(invite("bob@example.test", "t-bob")).rejects.toThrow(/team is full for its plan/);
  });

  it("an expired invitation revived by hand still can't take the team past its plan", async () => {
    // An old invitation the owner made when there was room (written by the server here), now expired.
    await db.query(
      `insert into public.invitations (business_id, email, role, token_hash, invited_by, expires_at) values ($1, 'bob@example.test', 'agent', ${hash("t-bob-old")}, $2, now() - interval '1 day')`,
      [biz, OWNER],
    );
    await as(db, ANN, () => db.query(`select public.accept_invitation('t-ann')`));
    expect(await activeMembers()).toBe(2);
    // The owner pushes the expiry forward through the API; accepting it is what's refused.
    await as(db, OWNER, () => db.query(`update public.invitations set expires_at = now() + interval '7 days' where email = 'bob@example.test'`));
    await expect(as(db, BOB, () => db.query(`select public.accept_invitation('t-bob-old')`))).rejects.toThrow(/team is full for its plan/);
    expect(await activeMembers()).toBe(2);
  });

  it("a deactivated member can't be switched back on once their place is taken", async () => {
    await as(db, OWNER, () => db.query(`update public.business_members set status = 'deactivated' where business_id = $1 and user_id = $2`, [biz, ANN]));
    await as(db, BOB, () => db.query(`select public.accept_invitation('t-bob-old')`));
    expect(await activeMembers()).toBe(2);
    await expect(
      as(db, OWNER, () => db.query(`update public.business_members set status = 'active' where business_id = $1 and user_id = $2`, [biz, ANN])),
    ).rejects.toThrow(/team is full for its plan/);
  });

  it("nor switched back on as a second owner to get round the limit", async () => {
    await expect(
      as(db, OWNER, () => db.query(`update public.business_members set status = 'active', role = 'owner' where business_id = $1 and user_id = $2`, [biz, ANN])),
    ).rejects.toThrow(/team is full for its plan/);
  });

  it("a bigger plan makes room, and a lapsed plan is Free again", async () => {
    await setPlan("pro");
    await as(db, OWNER, () => db.query(`update public.business_members set status = 'active' where business_id = $1 and user_id = $2`, [biz, ANN]));
    expect(await activeMembers()).toBe(3);
    await invite("cy@example.test", "t-cy");
    // The paid period ends before Cy accepts: nobody new joins, and the people already there stay.
    await setPlan("pro", "now() - interval '1 minute'");
    await expect(as(db, CY, () => db.query(`select public.accept_invitation('t-cy')`))).rejects.toThrow(/team is full for its plan/);
    expect(await activeMembers()).toBe(3);
  });

  it("changing a member's role doesn't need a free place", async () => {
    await as(db, OWNER, () => db.query(`update public.business_members set role = 'marketing' where business_id = $1 and user_id = $2`, [biz, BOB]));
    const { rows } = await db.query<{ role: string }>(`select role from public.business_members where business_id = $1 and user_id = $2`, [biz, BOB]);
    expect(rows[0]!.role).toBe("marketing");
  });

});

describe("match-email sign-ups", () => {
  it("remember the chat they came from, and forget it when the chat is deleted", async () => {
    const conv = (
      await db.query<{ id: string }>(`insert into public.messenger_conversations (business_id, channel, buyer_id) values ($1, 'app', $2) returning id`, [biz, CY])
    ).rows[0]!.id;
    const alert = (
      await db.query<{ id: string }>(
        `insert into public.match_alerts (email, consent_text, source_business_id, source_conversation_id)
         values ('buyer@example.test', 'Agreed in a MyHomeSeller chat (test).', $1, $2) returning id`,
        [biz, conv],
      )
    ).rows[0]!.id;
    const fromChat = () =>
      db.query<{ n: number }>(`select count(*)::int as n from public.match_alerts where source_conversation_id = $1`, [conv]).then((r) => r.rows[0]!.n);
    expect(await fromChat()).toBe(1);

    // People still can't read the table, the owner of the business included.
    const seen = await as(db, OWNER, () => db.query(`select id from public.match_alerts`));
    expect(seen.rows).toHaveLength(0);

    await db.query(`delete from public.messenger_conversations where id = $1`, [conv]);
    const { rows } = await db.query<{ source_conversation_id: string | null }>(`select source_conversation_id from public.match_alerts where id = $1`, [alert]);
    expect(rows[0]!.source_conversation_id).toBeNull();
  });
});
