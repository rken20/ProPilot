/**
 * Builds the sample data for the no-login demo (apps/web/src/demo/data.json).
 *
 * It runs every migration in an in-memory Postgres, fills it with a made-up
 * business ("Sample Realty", Iloilo) and a few others, then writes out every
 * table and the answers of the database functions the screens call. Because the
 * rows come from the real schema, they have the real columns and defaults.
 *
 * Everything here is invented: no real person, phone number, email or listing.
 *
 * Run from packages/db-tests:  node scripts/demo-seed.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { as, freshDb } from "../src/harness.ts";

const OUT = join(import.meta.dirname, "../../../apps/web/src/demo/data.json");
const id = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// People
const MARIA = id(1); // owner of Sample Realty, and the app's owner-admin, so the admin screens open
const PAOLO = id(2); // her agent
const LIZA = id(3); // owner of Iloilo Prime Realty
const RAMON = id(4); // owner of Jaro Lots
const NINA = id(5); // owner of Flores Homes, new this week
const BEA = id(6); // a buyer
const CARLO = id(7); // a buyer

const db = await freshDb();
const q = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => db.query<T>(sql, params).then((r) => r.rows);
const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await q<T>(sql, params))[0]!;

await db.exec(`
  insert into auth.users (id, email, last_sign_in_at, raw_user_meta_data) values
    ('${MARIA}', 'maria@example.test', now() - interval '20 minutes', '{"full_name":"Maria Santos"}'),
    ('${PAOLO}', 'paolo@example.test', now() - interval '1 day', '{"full_name":"Paolo Reyes"}'),
    ('${LIZA}', 'liza@example.test', now() - interval '3 hours', '{"full_name":"Liza Tan"}'),
    ('${RAMON}', 'ramon@example.test', now() - interval '9 days', '{"full_name":"Ramon Cruz"}'),
    ('${NINA}', 'nina@example.test', now() - interval '2 days', '{"full_name":"Nina Flores"}'),
    ('${BEA}', 'bea@example.test', now() - interval '5 hours', '{"full_name":"Bea Lim","account_type":"buyer"}'),
    ('${CARLO}', 'carlo@example.test', now() - interval '4 days', '{"full_name":"Carlo Dizon","account_type":"buyer"}');
  update public.profiles set is_superadmin = true, is_app_owner = true, phone = '0917 555 0100' where id = '${MARIA}';
  update public.profiles set created_at = now() - interval '40 days' where id in ('${MARIA}', '${LIZA}');
  update public.profiles set created_at = now() - interval '33 days' where id = '${PAOLO}';
  update public.profiles set created_at = now() - interval '21 days' where id in ('${RAMON}', '${BEA}');
  update public.profiles set created_at = now() - interval '6 days' where id = '${CARLO}';
  update public.profiles set created_at = now() - interval '2 days' where id = '${NINA}';
`);

const business = (user: string, name: string, type: string) =>
  as(db, user, async () => (await one<{ id: string }>(`select public.create_business($1, $2::public.business_type) as id`, [name, type])).id);
const SAMPLE = await business(MARIA, "Sample Realty", "brokerage");
const PRIME = await business(LIZA, "Iloilo Prime Realty", "brokerage");
const JARO = await business(RAMON, "Jaro Lots", "independent_agent");
const FLORES = await business(NINA, "Flores Homes", "independent_agent");
await q(`insert into public.business_members (business_id, user_id, role, status) values ($1, $2, 'agent', 'active')`, [SAMPLE, PAOLO]);
await q(`update public.businesses set created_at = now() - interval '40 days', phone = '0917 555 0100', email = 'hello@samplerealty.example', address = 'Jaro, Iloilo City' where id = $1`, [SAMPLE]);
await q(`update public.businesses set created_at = now() - interval '40 days' where id = $1`, [PRIME]);
await q(`update public.businesses set created_at = now() - interval '21 days' where id = $1`, [JARO]);

// Plans and money -----------------------------------------------------------
const plan = async (code: string) => (await one<{ id: string }>(`select id from public.plans where code = $1`, [code])).id;
const [BASIC, PRO, AGENCY] = [await plan("basic"), await plan("pro"), await plan("agency")];
await q(
  `insert into public.subscriptions (business_id, plan_id, current_period_start, current_period_end) values
     ($1, $2, now() - interval '9 days', now() + interval '21 days'),
     ($3, $4, now() - interval '12 days', now() + interval '18 days')`,
  [SAMPLE, AGENCY, PRIME, PRO],
);
// This month's payments are dated inside this month (Manila time), so the admin's "money in this month" isn't empty
// whatever day the sample is built on.
const paid = async (daysAgo: number) =>
  (
    await one<{ at: string }>(
      `select least(now() - interval '5 minutes', greatest(m + interval '2 hours', now() - $1::int * interval '1 day'))::text as at
       from (select date_trunc('month', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila' as m) x`,
      [daysAgo],
    )
  ).at;
const [paidSample, paidPrime] = [await paid(9), await paid(12)];
await q(
  `insert into public.payments (business_id, plan_id, amount_minor, method, reference, payer_name, status, submitted_by, reviewed_by, reviewed_at, period_start, period_end, created_at) values
     ($1, $2, 249900, 'gcash', '1000000000001', 'Maria Santos', 'confirmed', $5, $5, $7::timestamptz, $7::timestamptz, $7::timestamptz + interval '30 days', $7::timestamptz),
     ($1, $2, 249900, 'gcash', '1000000000002', 'Maria Santos', 'confirmed', $5, $5, $7::timestamptz - interval '30 days', $7::timestamptz - interval '30 days', $7::timestamptz, $7::timestamptz - interval '30 days'),
     ($3, $4, 99900, 'gcash', '1000000000003', 'Liza Tan', 'confirmed', $6, $5, $8::timestamptz, $8::timestamptz, $8::timestamptz + interval '30 days', $8::timestamptz),
     ($3, $4, 99900, 'gcash', '1000000000004', 'Liza Tan', 'confirmed', $6, $5, $8::timestamptz - interval '30 days', $8::timestamptz - interval '30 days', $8::timestamptz, $8::timestamptz - interval '30 days')`,
  [SAMPLE, AGENCY, PRIME, PRO, MARIA, LIZA, paidSample, paidPrime],
);
// A payment waiting for the admin, and an AI credit pack bought.
await q(
  `insert into public.payments (business_id, plan_id, amount_minor, method, reference, payer_name, status, submitted_by, created_at)
   values ($1, $2, 49900, 'gcash', '1000000000005', 'Nina Flores', 'pending', $3, now() - interval '3 hours')`,
  [FLORES, BASIC, NINA],
);
const pack = await one<{ id: string }>(
  `insert into public.payments (business_id, pack_code, amount_minor, method, reference, payer_name, status, submitted_by, reviewed_by, reviewed_at, created_at)
   values ($1, (select code from public.credit_packs order by sort_order limit 1), 14900, 'gcash', '1000000000006', 'Maria Santos', 'confirmed', $2, $2, now() - interval '4 days', now() - interval '4 days') returning id`,
  [SAMPLE, MARIA],
);
await q(`insert into public.ai_credit_lots (business_id, credits, remaining, expires_at, payment_id, created_at) values ($1, 1000, 940, now() + interval '361 days', $2, now() - interval '4 days')`, [SAMPLE, pack.id]);
// Two price checks from the Pricing Advisor, so its history isn't empty.
const priceCheck = (expectedSale: number, median: number) => ({
  comparables: [],
  pricePerSqm: { low: Math.round(median * 0.86), median, high: Math.round(median * 1.17), count: 6, of: "floor" },
  range: { low: Math.round(expectedSale * 0.97), high: Math.round(expectedSale * 1.16) },
  typicalAsking: Math.round(expectedSale / 0.93 / 1_000_000) * 1_000_000,
  expectedSale,
  options: { fast: Math.round(expectedSale * 0.97), market: Math.round(expectedSale * 1.05), premium: Math.round(expectedSale * 1.1) },
  adjustment: { percent: 0, reason: "Typical condition for the area." },
  advantages: [],
  basis: "comparables",
  comparedArea: null,
  confidence: "good",
  caveats: [],
});
await q(
  `insert into public.price_checks (business_id, created_by, property_id, input, result, created_at) values
     ($1, $2, null, $3, $4, now() - interval '2 days'),
     ($1, $2, null, $5, $6, now() - interval '6 days')`,
  [
    SAMPLE,
    MARIA,
    JSON.stringify({ location: "Jaro, Iloilo City", type: "house_and_lot", floorArea: 140, lotArea: 180, bedrooms: 3, bathrooms: 2, condition: "good" }),
    JSON.stringify(priceCheck(630000000, 4500000)),
    JSON.stringify({ location: "Mandurriao, Iloilo City", type: "condominium", floorArea: 48, bedrooms: 2, bathrooms: 1, condition: "new" }),
    JSON.stringify(priceCheck(405000000, 8440000)),
  ],
);
await q(`insert into public.seller_verifications (business_id, verified_at, verified_by, note) values ($1, now() - interval '30 days', $3, 'PRC broker ID checked, valid'), ($2, now() - interval '35 days', $3, 'PRC broker ID checked, valid')`, [SAMPLE, PRIME, MARIA]);

// Listings ------------------------------------------------------------------
type Listing = { n: number; biz: string; by: string; name: string; type: string; location: string; price: number; status?: string; days: number; photos: string[]; description: string; map?: string; capacity?: string };
const LISTINGS: Listing[] = [
  { n: 101, biz: SAMPLE, by: MARIA, name: "3BR House and Lot in Jaro", type: "house_and_lot", location: "Jaro, Iloilo City", price: 6_500_000, days: 26, photos: ["house-exterior-1040.webp", "condo-living-1040.webp", "townhouse-dining-720.webp"], description: "A bright three-bedroom home on a quiet street in Jaro, ten minutes from the plaza. 120 sqm lot, 95 sqm floor area, two bathrooms, covered parking for one car and a small garden in front. Clean title, ready for bank or Pag-IBIG financing." },
  { n: 102, biz: SAMPLE, by: MARIA, name: "2BR Condo in Mandurriao", type: "condominium", location: "Mandurriao, Iloilo City", price: 4_200_000, days: 19, photos: ["condo-living-1040.webp", "townhouse-dining-720.webp"], description: "Two-bedroom corner unit on the 9th floor, 58 sqm, with a balcony facing the river. Walking distance to the business park and the esplanade. The building has a pool, a gym and 24-hour security. Sold semi-furnished." },
  { n: 103, biz: SAMPLE, by: PAOLO, name: "Townhouse in Pavia", type: "townhouse", location: "Pavia, Iloilo", price: 3_100_000, days: 12, photos: ["townhouse-dining-720.webp", "house-exterior-1040.webp"], description: "Two-storey townhouse in a gated subdivision in Pavia. Three bedrooms, two bathrooms, 60 sqm lot and 78 sqm floor area. Near the public market and a 15-minute drive to the city." },
  { n: 104, biz: SAMPLE, by: PAOLO, name: "150 sqm Lot in Oton", type: "lot", location: "Oton, Iloilo", price: 1_200_000, days: 8, photos: [], description: "Flat residential lot inside a subdivision in Oton, 150 sqm, with water and power lines at the street. Good for a first home. Clean title in the seller's name." },
  { n: 105, biz: SAMPLE, by: MARIA, name: "4BR Family Home in Arevalo", type: "house_and_lot", location: "Arevalo, Iloilo City", price: 9_800_000, status: "reserved", days: 31, photos: ["house-exterior-1040.webp", "townhouse-dining-720.webp"], description: "A four-bedroom family home near the Arevalo plaza. 240 sqm lot, 180 sqm floor area, three bathrooms, a maid's room and parking for two cars." },
  { n: 106, biz: SAMPLE, by: MARIA, name: "Studio Condo near SM City", type: "condominium", location: "Mandurriao, Iloilo City", price: 2_600_000, status: "sold", days: 38, photos: ["condo-living-1040.webp"], description: "A 24 sqm studio five minutes on foot from SM City Iloilo. Furnished and rented until it sold." },
  { n: 111, biz: PRIME, by: LIZA, name: "Corner Lot in Savannah, Oton", type: "lot", location: "Oton, Iloilo", price: 2_400_000, days: 15, photos: ["house-exterior-1040.webp"], description: "A 200 sqm corner lot in a gated community with a clubhouse and a pool." },
  { n: 112, biz: PRIME, by: LIZA, name: "3BR Condo in Iloilo Business Park", type: "condominium", location: "Mandurriao, Iloilo City", price: 8_900_000, days: 22, photos: ["condo-living-1040.webp"], description: "A three-bedroom unit with parking, on a high floor facing the city." },
  { n: 121, biz: JARO, by: RAMON, name: "Residential Lot in Jaro", type: "lot", location: "Jaro, Iloilo City", price: 1_800_000, days: 18, photos: [], description: "A 120 sqm lot near the Jaro plaza.", capacity: "owner" },
];
for (const l of LISTINGS) {
  await q(
    `insert into public.properties (id, business_id, name, type, location, price_minor, reservation_fee_minor, status, description, created_by, created_at, is_public, seller_capacity, seller_license, declared_at, declared_by, map_query, sold_at)
     values ($1, $2, $3, $4::public.property_type, $5, $6, $7, $8::public.property_status, $9, $10, now() - make_interval(days => $11), true, $12, $13, now() - make_interval(days => $11), $10, $5, $14)`,
    [id(l.n), l.biz, l.name, l.type, l.location, l.price * 100, l.type === "lot" ? 2_000_000 : 5_000_000, l.status ?? "available", l.description, l.by, l.days, l.capacity ?? "broker", l.capacity === "owner" ? null : "PRC 0012345", l.status === "sold" ? new Date(Date.now() - 5 * 864e5).toISOString() : null],
  );
  for (const [i, file] of l.photos.entries()) {
    const size: Record<string, [number, number]> = { "house-exterior-1040.webp": [1040, 585], "condo-living-1040.webp": [1040, 650], "townhouse-dining-720.webp": [720, 960] };
    // The file name is one of the stock photos in public/images; the demo shows that picture.
    const path = `${l.biz}/${id(l.n)}/${i}-${file}`;
    await q(`insert into public.property_media (property_id, business_id, storage_path, thumb_path, kind, sort_order, width, height) values ($1, $2, $3, $3, 'photo', $4, $5, $6)`, [id(l.n), l.biz, path, i, size[file]![0], size[file]![1]]);
  }
}
// Size and rooms, as each description states them (the lots have a lot area only).
for (const [n, floor, lot, beds, baths] of [[101, 95, 120, 3, 2], [102, 58, null, 2, null], [103, 78, 60, 3, 2], [104, null, 150, null, null], [105, 180, 240, 4, 3], [106, 24, null, 0, null], [111, null, 200, null, null], [112, null, null, 3, null], [121, null, 120, null, null]] as const) {
  await q(`update public.properties set floor_area_sqm = $2, lot_area_sqm = $3, bedrooms = $4, bathrooms = $5 where id = $1`, [id(n), floor, lot, beds, baths]);
}
await q(`insert into public.listing_floors (property_id, business_id, min_price_minor, accept_price_minor, updated_by) values ($1, $2, 600000000, 630000000, $3)`, [id(101), SAMPLE, MARIA]).catch(() => undefined);

// Page views a day, for the last 30 days -------------------------------------
for (const [n, base] of [[101, 14], [102, 9], [103, 6], [104, 3], [105, 4]] as const) {
  await q(
    `insert into public.listing_views (property_id, business_id, day, views)
     select $1, $2, (current_date - g)::date, greatest(0, ($3 + ((g * 7 + $4) % 9) - g / 3)::int)
     from generate_series(0, 29) g`,
    [id(n), SAMPLE, base, n],
  );
}

// Facebook Page, chats and inquiries -----------------------------------------
const page = await one<{ id: string }>(
  `insert into public.facebook_pages (business_id, page_id, name, page_token_enc, tasks, fb_user_id, connected_by, connected_at, messenger_enabled, messenger_subscribed_at)
   values ($1, '100000000000001', 'Sample Realty Iloilo', 'demo', array['MANAGE','CREATE_CONTENT','MESSAGING'], '200000000000001', $2, now() - interval '25 days', true, now() - interval '25 days') returning id`,
  [SAMPLE, MARIA],
);
await q(`insert into public.agent_settings (business_id, enabled, follow_up_days, updated_by) values ($1, true, 3, $2) on conflict (business_id) do update set enabled = true`, [SAMPLE, MARIA]);

type Chat = { n: number; name: string; psid: string; prop: number; hoursAgo: number; attention?: string; mode?: string; lead?: { phone: string; status: string; notes?: string }; msgs: [string, string][] };
const CHATS: Chat[] = [
  { n: 201, name: "Ana Villanueva", psid: "30000000001", prop: 101, hoursAgo: 1, lead: { phone: "0917 555 0111", status: "scheduled", notes: "Wants to view on Saturday morning with her husband." }, msgs: [
    ["buyer", "Hi! Available pa po ba yung 3BR sa Jaro?"],
    ["ai", "Hi Ana! Yes, available pa ang 3BR House and Lot in Jaro, ₱6,500,000. 120 sqm ang lot at 95 sqm ang floor area. Gusto mo bang mag-schedule ng viewing?"],
    ["buyer", "Pwede po ba Pag-IBIG?"],
    ["ai", "Yes, ready ito for bank or Pag-IBIG financing, clean title. Kailan ka pwede for a viewing? Kukunin ko lang ang pangalan at mobile number mo para ma-confirm ni Maria."],
    ["buyer", "Saturday morning sana. Ana Villanueva, 0917 555 0111"],
    ["ai", "Salamat, Ana! Na-forward ko na kay Maria ang request mo for Saturday morning. Siya ang magko-confirm ng oras."],
  ] },
  { n: 202, name: "Jun Ramos", psid: "30000000002", prop: 102, hoursAgo: 5, attention: "Asked for a discount. A person should answer.", msgs: [
    ["buyer", "How much is the 2BR condo in Mandurriao?"],
    ["ai", "Hi Jun! The 2BR Condo in Mandurriao is ₱4,200,000. It's a 58 sqm corner unit on the 9th floor with a balcony. Would you like to see it?"],
    ["buyer", "Can you do 3.8M if cash?"],
    ["ai", "I've passed your offer to the team. Someone from Sample Realty will get back to you about the price."],
  ] },
  { n: 203, name: "Grace Uy", psid: "30000000003", prop: 103, hoursAgo: 26, mode: "human", lead: { phone: "0917 555 0133", status: "contacted" }, msgs: [
    ["buyer", "Is the Pavia townhouse still available? I'm an OFW, my sister can view."],
    ["ai", "Hi Grace! Yes, the Townhouse in Pavia is available at ₱3,100,000. Your sister is welcome to view it. What day works for her?"],
    ["agent", "Hi Grace, this is Paolo from Sample Realty. I can meet your sister any afternoon this week. I'll also send the computation for Pag-IBIG."],
    ["buyer", "Thank you Paolo! She'll message you."],
  ] },
  { n: 204, name: "Mark Sy", psid: "30000000004", prop: 104, hoursAgo: 60, msgs: [
    ["buyer", "Magkano po ang lot sa Oton?"],
    ["ai", "Hi Mark! Ang 150 sqm Lot in Oton ay ₱1,200,000. May tubig at kuryente na sa kalsada. Gusto mo bang makita?"],
  ] },
];
for (const c of CHATS) {
  await q(
    `insert into public.messenger_conversations (id, business_id, page_row_id, page_id, psid, display_name, mode, taken_over_by, needs_attention, attention_reason, lead_name, lead_phone, lead_notes, property_id, lead_status, channel, created_at)
     values ($1, $2, $3, '100000000000001', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'messenger', now() - make_interval(hours => $15 + 2))`,
    [id(c.n), SAMPLE, page.id, c.psid, c.name, c.mode ?? "ai", c.mode === "human" ? PAOLO : null, Boolean(c.attention), c.attention ?? null, c.lead ? c.name : null, c.lead?.phone ?? null, c.lead?.notes ?? null, id(c.prop), c.lead?.status ?? "none", c.hoursAgo],
  );
  for (const [i, [sender, body]] of c.msgs.entries()) {
    const minutes = c.hoursAgo * 60 + (c.msgs.length - i) * 2;
    await q(`insert into public.messenger_messages (conversation_id, business_id, sender, sent_by, body, created_at) values ($1, $2, $3, $4, $5, now() - make_interval(mins => $6))`, [id(c.n), SAMPLE, sender, sender === "agent" ? PAOLO : null, body, minutes]);
  }
  await q(
    `update public.messenger_conversations set last_message_at = now() - make_interval(mins => $2), last_inbound_at = now() - make_interval(mins => $2 + 2), last_read_at = case when $3 then null else now() end where id = $1`,
    [id(c.n), c.hoursAgo * 60 + 2, Boolean(c.attention)],
  );
}

type Inquiry = { name: string; phone: string; prop: number; days: number; status: string; date?: number; budget?: string; message: string; email?: string };
const INQUIRIES: Inquiry[] = [
  { name: "Rico Bautista", phone: "0917 555 0141", prop: 101, days: 0, status: "new", date: 3, budget: "Up to ₱7M, bank loan", message: "Can I view this weekend? I'm relocating from Manila in January." },
  { name: "Tess Mendoza", phone: "0917 555 0142", prop: 102, days: 2, status: "contacted", budget: "₱4M to ₱4.5M", message: "Is the unit furnished? What are the monthly dues?", email: "tess@example.test" },
  { name: "Leo Garcia", phone: "0917 555 0143", prop: 105, days: 9, status: "scheduled", date: -2, budget: "Cash", message: "We'd like to see the house with our parents." },
  { name: "Joy Salazar", phone: "0917 555 0144", prop: 103, days: 6, status: "completed", date: -3, message: "Looking for a starter home near Pavia market." },
];
for (const v of INQUIRIES) {
  await q(
    `insert into public.viewing_requests (business_id, property_id, buyer_name, buyer_phone, buyer_email, preferred_date, budget_note, message, channel, created_at)
     values ($1, $2, $3, $4, $5, case when $6::int is null then null else current_date + $6::int end, $7, $8, 'listing_page', now() - make_interval(days => $9, hours => 2))`,
    [SAMPLE, id(v.prop), v.name, v.phone, v.email ?? null, v.date ?? null, v.budget ?? null, v.message, v.days],
  );
  if (v.status !== "new")
    await q(
      `update public.viewing_requests set status = $2::public.viewing_status, first_response_at = created_at + interval '25 minutes', responded_by = $3,
         scheduled_at = case when $2 in ('scheduled', 'completed') then (preferred_date + time '10:00') at time zone 'Asia/Manila' else null end
       where buyer_name = $1`,
      [v.name, v.status, MARIA],
    );
}

// Leads: the chats and inquiries made them; add three by hand and move them along ---
await as(db, MARIA, async () => {
  for (const [name, phone, prop, note] of [
    ["Dr. Ben Chua", "0917 555 0151", 105, "Referred by a past client. Looking for a family home near Arevalo."],
    ["Mila Torres", "0917 555 0152", 106, "Investor. Bought the studio near SM for rental."],
    ["Noel Aquino", "0917 555 0153", 102, "Asked for a lower price, then went quiet."],
  ] as const)
    await q(`insert into public.prospects (business_id, name, phone, source, property_id, notes, created_by) values ($1, $2, $3, 'manual', $4, $5, $6)`, [SAMPLE, name, phone, id(prop), note, MARIA]);
});
// People who chatted but haven't left a number yet are leads too.
for (const [name, chat, prop] of [["Jun Ramos", 202, 102], ["Mark Sy", 204, 104]] as const) {
  const made = await one<{ id: string }>(`insert into public.prospects (business_id, name, source, property_id) values ($1, $2, 'messenger', $3) returning id`, [SAMPLE, name, id(prop)]);
  await q(`update public.messenger_conversations set prospect_id = $2 where id = $1`, [id(chat), made.id]);
}
type Lead = { name: string; stage: string; score: number; temp: string; reason: string; assigned?: string; value?: number; budget?: [number, number]; areas?: string[]; types?: string[]; timeline?: string; financing?: string; missing?: string[]; next?: [string, number]; lost?: string; daysQuiet?: number };
const LEADS: Lead[] = [
  { name: "Ana Villanueva", stage: "viewing", score: 86, temp: "hot", reason: "Viewing set for Saturday, financing by Pag-IBIG, wants to move in soon.", assigned: MARIA, budget: [6_000_000, 7_000_000], areas: ["Jaro"], types: ["house_and_lot"], timeline: "asap", financing: "pagibig", next: ["Confirm the Saturday viewing time", 1] },
  { name: "Jun Ramos", stage: "offer", score: 78, temp: "hot", reason: "Offered ₱3.8M in cash for the condo.", assigned: MARIA, value: 3_800_000, budget: [3_500_000, 4_000_000], areas: ["Mandurriao"], types: ["condominium"], timeline: "1_3_months", financing: "cash", next: ["Answer the ₱3.8M cash offer", 0] },
  { name: "Grace Uy", stage: "qualified", score: 64, temp: "warm", reason: "OFW buyer, sister will view, asking about Pag-IBIG.", assigned: PAOLO, budget: [2_800_000, 3_300_000], areas: ["Pavia"], types: ["townhouse"], timeline: "3_6_months", financing: "pagibig", missing: [], next: ["Send the Pag-IBIG computation", 2] },
  { name: "Mark Sy", stage: "inquiry", score: 31, temp: "cold", reason: "Asked the price once and hasn't replied.", assigned: PAOLO, types: ["lot"], missing: ["budget", "timeline", "financing"], daysQuiet: 3 },
  { name: "Rico Bautista", stage: "inquiry", score: 72, temp: "hot", reason: "Relocating in January, bank loan, wants a viewing this weekend.", budget: [6_000_000, 7_000_000], areas: ["Jaro"], types: ["house_and_lot"], timeline: "asap", financing: "bank", next: ["Call to set the weekend viewing", 0] },
  { name: "Tess Mendoza", stage: "qualified", score: 58, temp: "warm", reason: "Clear budget, asking about dues and furniture.", assigned: MARIA, budget: [4_000_000, 4_500_000], areas: ["Mandurriao"], types: ["condominium"], timeline: "3_6_months", financing: "bank", next: ["Send the dues and what stays in the unit", 1] },
  { name: "Leo Garcia", stage: "reservation", score: 92, temp: "hot", reason: "Viewed with family and paid the reservation fee.", assigned: MARIA, value: 9_800_000, budget: [9_000_000, 10_000_000], areas: ["Arevalo"], types: ["house_and_lot"], timeline: "asap", financing: "cash", next: ["Prepare the contract to sell", 3] },
  { name: "Joy Salazar", stage: "viewing", score: 55, temp: "warm", reason: "Viewed the townhouse, comparing with one other.", assigned: PAOLO, budget: [2_500_000, 3_200_000], areas: ["Pavia", "Oton"], types: ["townhouse", "house_and_lot"], timeline: "3_6_months", financing: "pagibig", missing: [], daysQuiet: 3 },
  { name: "Dr. Ben Chua", stage: "qualified", score: 61, temp: "warm", reason: "Referral, family home in Arevalo, flexible timing.", assigned: MARIA, budget: [8_000_000, 11_000_000], areas: ["Arevalo"], types: ["house_and_lot"], timeline: "6_plus_months", financing: "bank" },
  { name: "Mila Torres", stage: "won", score: 95, temp: "hot", reason: "Bought the studio for rental.", assigned: MARIA, value: 2_600_000, types: ["condominium"], financing: "cash" },
  { name: "Noel Aquino", stage: "lost", score: 20, temp: "cold", reason: "Stopped replying after asking for a lower price.", assigned: PAOLO, lost: "Chose another condo", types: ["condominium"] },
];
for (const l of LEADS) {
  await q(
    `update public.prospects set stage = $2, score = $3, temperature = $4, score_reason = $5, assigned_to = $6, deal_value_minor = $7,
       budget_min_minor = $8, budget_max_minor = $9, areas = $10, property_types = $11, timeline = $12, financing = $13, missing = $14,
       next_step = $15, next_step_at = case when $16::int is null then null else now() + make_interval(days => $16::int) end, lost_reason = $17,
       facts_by = 'ai', qualified_at = now() - interval '6 hours', needs_qualify = false,
       last_activity_at = now() - make_interval(days => $18), closed_at = case when $2 in ('won', 'lost') then now() - interval '5 days' else null end
     where business_id = $19 and name = $1`,
    [l.name, l.stage, l.score, l.temp, l.reason, l.assigned ?? null, l.value ? l.value * 100 : null, l.budget ? l.budget[0] * 100 : null, l.budget ? l.budget[1] * 100 : null, l.areas ?? [], l.types ?? [], l.timeline ?? null, l.financing ?? null, l.missing ?? [], l.next?.[0] ?? null, l.next?.[1] ?? null, l.lost ?? null, l.daysQuiet ?? 0, SAMPLE],
  );
}
const lead = async (name: string) => {
  const row = (await q<{ id: string }>(`select id from public.prospects where business_id = $1 and name = $2`, [SAMPLE, name]))[0];
  if (!row) throw new Error(`no lead called ${name}; have: ${(await q<{ name: string; source: string }>(`select name, source from public.prospects`)).map((r) => `${r.name}/${r.source}`).join(", ")}`);
  return row.id;
};
// Owners who may sell through Sample Realty (seller leads), for the Follow-up Assistant's Sellers tab.
for (const [name, phone, stage, quiet, note] of [
  ["Teresa Villa", "0917 555 0141", "qualified", 5, "Owns a 4BR house in Molo, inherited. Wants about ₱8M. Has the title; tax declaration still with her brother."],
  ["Arnel Pascual", "0917 555 0142", "inquiry", 4, "Asked what we charge to sell his lot in Oton. Sent him our listing steps."],
] as const) {
  const made = await one<{ id: string }>(
    `insert into public.prospects (business_id, name, phone, kind, source, stage, assigned_to, created_by, last_activity_at, created_at)
     values ($1, $2, $3, 'seller', 'manual', $4, $5, $5, now() - make_interval(days => $6::int), now() - make_interval(days => $6::int + 3)) returning id`,
    [SAMPLE, name, phone, stage, MARIA, quiet],
  );
  await q(`insert into public.prospect_events (business_id, prospect_id, kind, body, actor, created_at) values ($1, $2, 'note', $3, $4, now() - make_interval(days => $5::int))`, [SAMPLE, made.id, note, MARIA, quiet]);
}
await q(`insert into public.prospect_events (business_id, prospect_id, kind, body, actor, created_at) values ($1, $2, 'note', 'Called. Husband prefers Saturday at 10 AM.', $3, now() - interval '50 minutes')`, [SAMPLE, await lead("Ana Villanueva"), MARIA]);
await q(`insert into public.prospect_events (business_id, prospect_id, kind, body, actor, created_at) values ($1, $2, 'note', 'Paid the ₱50,000 reservation fee by bank transfer.', $3, now() - interval '2 days')`, [SAMPLE, await lead("Leo Garcia"), MARIA]);
await q(`insert into public.listing_matches (business_id, property_id, prospect_id, matched_by, score) values ($1, $2, $3, $4, 88), ($1, $2, $5, $4, 74)`, [SAMPLE, id(101), await lead("Rico Bautista"), MARIA, await lead("Dr. Ben Chua")]).catch((e) => console.warn("listing_matches:", String(e.message)));
await q(`insert into public.listing_offers (business_id, property_id, conversation_id, prospect_id, buyer_name, amount_minor, outcome) values ($1, $2, $3, $4, 'Jun Ramos', 380000000, 'pending')`, [SAMPLE, id(102), id(202), await lead("Jun Ramos")]).catch((e) => console.warn("listing_offers:", String(e.message)));

// The AI sales team's suggestions, waiting for a yes ----------------------------
await q(
  `insert into public.agent_tasks (business_id, prospect_id, agent, kind, title, reason, draft, conversation_id, status, due_at, proposed_stage, created_at) values
     ($1, $2, 'follow_up', 'message', 'Follow up with Mark Sy', 'Asked the price of the Oton lot 3 days ago and hasn''t replied.', 'Hi Mark! Si Paolo ito ng Sample Realty. Available pa ang 150 sqm lot sa Oton. Gusto mo bang makita ito ngayong weekend? Pwede rin kitang padalhan ng location map.', $3, 'proposed', now() + interval '1 day', null, now() - interval '5 hours'),
     ($1, $4, 'pipeline', 'stage', 'Move Rico Bautista to Qualified', 'He gave a budget, an area and a move-in date, and asked for a viewing.', null, null, 'proposed', null, 'qualified', now() - interval '4 hours'),
     ($1, $5, 'follow_up', 'reminder', 'Check in with Joy Salazar', 'Viewed the townhouse 3 days ago. No word since.', null, null, 'proposed', now() + interval '1 day', null, now() - interval '5 hours'),
     ($1, $6, 'follow_up', 'message', 'Sent the dues to Tess Mendoza', 'She asked about monthly dues.', 'Hi Tess! The dues are ₱85 per sqm a month, about ₱4,930 for the unit.', null, 'done', null, null, now() - interval '2 days')`,
  [SAMPLE, await lead("Mark Sy"), id(204), await lead("Rico Bautista"), await lead("Joy Salazar"), await lead("Tess Mendoza")],
);
await q(
  `insert into public.agent_runs (business_id, agent, trigger, status, summary, proposed, started_at, finished_at) values
     ($1, 'qualifier', 'schedule', 'ok', 'Scored 11 leads: 4 hot, 4 warm, 3 cold.', 0, now() - interval '5 hours', now() - interval '5 hours' + interval '40 seconds'),
     ($1, 'follow_up', 'schedule', 'ok', 'Found 2 quiet leads and drafted 1 message.', 2, now() - interval '5 hours', now() - interval '5 hours' + interval '25 seconds'),
     ($1, 'pipeline', 'schedule', 'ok', 'Suggested 1 stage change.', 1, now() - interval '4 hours', now() - interval '4 hours' + interval '12 seconds'),
     ($1, 'matcher', 'schedule', 'ok', 'Matched 2 buyers to the Jaro house.', 0, now() - interval '4 hours', now() - interval '4 hours' + interval '9 seconds')`,
  [SAMPLE],
);
await q(`insert into public.ai_uses (business_id, feature, credits, created_at) select $1, 'ask', 0, now() - make_interval(days => g) from generate_series(0, 13) g`, [SAMPLE]);

// Marketing: video ads, Facebook posts and boosts -------------------------------
const video = async (prop: number, template: string, headline: string, days: number) =>
  (
    await one<{ id: string }>(
      `insert into public.video_ads (business_id, created_by, property_id, template, shape, ad_text, created_at) values ($1, $2, $3, $4, 'vertical', $5, now() - make_interval(days => $6)) returning id`,
      [SAMPLE, MARIA, id(prop), template, JSON.stringify({ headline, lines: ["3 bedrooms, 2 bathrooms", "120 sqm lot", "Ready for bank or Pag-IBIG"], cta: "Message us to view" }), days],
    )
  ).id;
const V1 = await video(101, "showcase", "Your family home in Jaro", 10);
const V2 = await video(102, "elegant", "Wake up to the river", 4);
const post = async (n: number, prop: number, kind: string, days: number, videoAd: string | null) =>
  q(
    `insert into public.facebook_posts (id, business_id, property_id, page_id, page_name, kind, status, fb_post_id, permalink_url, created_by, created_at, video_ad_id, fb_video_id)
     values ($1, $2, $3, '100000000000001', 'Sample Realty Iloilo', $4, 'published', $5, 'https://www.facebook.com/', $6, now() - make_interval(days => $7), $8, $9)`,
    [id(n), SAMPLE, id(prop), kind, `100000000000001_${900000 + n}`, MARIA, days, videoAd, videoAd ? String(700000000 + n) : null],
  );
await post(301, 101, "video", 9, V1);
await post(302, 102, "video", 3, V2);
await post(303, 103, "photos", 11, null);
await post(304, 104, "photos", 6, null);
await q(
  `insert into public.meta_ad_connections (business_id, fb_user_id, user_token_enc, token_expires_at, ad_account_id, ad_account_name, connected_by) values ($1, '200000000000001', 'demo', now() + interval '50 days', '100000000001', 'Sample Realty Ads', $2)`,
  [SAMPLE, MARIA],
);
await q(
  `insert into public.ad_boosts (business_id, facebook_post_id, property_id, ad_account_id, campaign_id, adset_id, creative_id, ad_id, daily_budget_minor, days, total_minor, radius_km, area_label, status, approved_by, approved_at, starts_at, ends_at, spend_minor, impressions, reach, chats, results_at, created_at) values
     ($1, $2, $3, '100000000001', '120000000001', '120000000002', '120000000003', '120000000004', 30000, 5, 150000, 20, 'Jaro, Iloilo City', 'finished', $6, now() - interval '8 days', now() - interval '8 days', now() - interval '3 days', 148200, 18450, 9320, 14, now() - interval '3 days', now() - interval '8 days'),
     ($1, $4, $5, '100000000001', '120000000011', '120000000012', '120000000013', '120000000014', 30000, 5, 150000, 20, 'Mandurriao, Iloilo City', 'active', $6, now() - interval '2 days', now() - interval '2 days', now() + interval '3 days', 58900, 7210, 3980, 5, now() - interval '2 hours', now() - interval '2 days')`,
  [SAMPLE, id(301), id(101), id(302), id(102), MARIA],
);

// Admin: one seller waiting to be verified, one listing report -------------------
await q(
  `insert into public.verification_requests (business_id, capacity, files, status, consent_at, submitted_by, submitted_at, created_at)
   values ($1, 'owner', $2, 'pending', now() - interval '1 day', $3, now() - interval '1 day', now() - interval '1 day')`,
  [FLORES, JSON.stringify([{ kind: "gov_id", path: `${FLORES}/demo/gov_id.jpg`, mime: "image/jpeg", size: 1_240_000 }, { kind: "ownership", path: `${FLORES}/demo/ownership.pdf`, mime: "application/pdf", size: 2_050_000 }]), NINA],
);
await q(`insert into public.listing_reports (property_id, business_id, source, reason, details, status, created_at) values ($1, $2, 'visitor', 'misleading', 'The lot size in the description does not match the title shown at the viewing.', 'open', now() - interval '2 days')`, [id(121), JARO]);
await q(`insert into public.favorites (user_id, property_id) values ($1, $2), ($1, $3)`, [BEA, id(101), id(112)]).catch((e) => console.warn("favorites:", String(e.message)));

// Write it out ----------------------------------------------------------------
// Leads made by the database when an inquiry or chat arrives are dated "now". Date them, and
// their first timeline entries, from the inquiry or chat they came from.
await q(`
  with first as (
    select prospect_id, min(created_at) as at from (
      select prospect_id, created_at from public.viewing_requests
      union all select prospect_id, created_at from public.messenger_conversations
    ) x where prospect_id is not null group by 1
  )
  update public.prospects p set created_at = f.at from first f where f.prospect_id = p.id and p.created_at > f.at`);
await q(`
  update public.prospect_events e set created_at = p.created_at
  from public.prospects p
  where p.id = e.prospect_id and e.created_at > now() - interval '10 minutes' and p.created_at < now() - interval '10 minutes'`);

// Everyone in the sample has agreed to the Terms in force (apps/web/src/lib/legal.ts, TERMS_VERSION).
await q(`update public.profiles set terms_version = '2026-12-11', terms_accepted_at = created_at`);

// Support: one open report with the error it refers to, one resolved, and a few recorded errors.
await q(
  `insert into public.app_errors (ref, source, digest, message, path, route, user_id, business_id, times, created_at, last_seen_at) values
     ('MH-7A2F9C', 'server', '2817394410', 'Facebook did not answer in time while loading the Page''s recent posts.', '/app/properties/new', 'render: /app/properties/new', $1, $2, 3, now() - interval '5 hours', now() - interval '3 hours'),
     ('MH-41C0DE', 'client', null, 'The video could not be saved: the browser ran out of memory.', '/app/video', null, $3, $2, 1, now() - interval '2 days', now() - interval '2 days'),
     ('MH-B19E07', 'server', '1190237745', 'The map link could not be read.', '/app/properties', 'action: /app/properties', null, null, 1, now() - interval '6 days', now() - interval '6 days')`,
  [MARIA, SAMPLE, PAOLO],
);
await q(
  `insert into public.support_requests (ref, user_id, business_id, category, message, page, error_ref, status, admin_note, created_at, resolved_at, resolved_by) values
     ('SR-5D21A8', $1, $2, 'bug', 'When I add a property and tap Show recent posts, it loads for a long time and then shows an error.', '/app/properties/new', 'MH-7A2F9C', 'open', null, now() - interval '3 hours', null, null),
     ('SR-0C77F2', $3, $2, 'billing', 'I paid for Pro by GCash yesterday but my plan still says Basic.', '/app/billing', null, 'resolved', 'Payment found and confirmed. Plan is now Pro.', now() - interval '4 days', now() - interval '4 days' + interval '2 hours', $1)`,
  [MARIA, SAMPLE, PAOLO],
);

// API usage: two weeks of AI calls for the sample business, and the balance last entered.
await q(
  `insert into public.api_usage (day, provider, model, feature, business_id, calls, errors, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, web_searches)
   select (now() at time zone 'Asia/Manila')::date - d, 'anthropic', 'claude-haiku-5-5', f.feature, $1,
          greatest(1, (f.calls * (0.7 + ((d * 7 + f.n) % 6) / 10.0))::int), case when d = 4 and f.feature = 'reply' then 2 else 0 end,
          (f.calls * f.tin * (0.7 + ((d * 7 + f.n) % 6) / 10.0))::bigint, (f.calls * f.tout * (0.7 + ((d * 7 + f.n) % 6) / 10.0))::bigint,
          (f.calls * f.cached * (0.7 + ((d * 7 + f.n) % 6) / 10.0))::bigint, 0, case when f.feature = 'price_check' then f.calls * 5 else 0 end
   from generate_series(0, 13) d,
        (values ('reply', 1, 60, 700, 420, 1300), ('qualifier', 2, 14, 1850, 600, 0), ('ask', 3, 6, 4350, 600, 0), ('writing', 4, 3, 530, 700, 0),
                ('reply_helper', 5, 5, 980, 500, 0), ('follow_up', 6, 4, 930, 400, 0), ('video_plan', 7, 1, 4970, 1000, 0)) as f(feature, n, calls, tin, tout, cached)`,
  [SAMPLE],
);
await q(
  `insert into public.api_usage (day, provider, model, feature, business_id, calls, input_tokens, output_tokens, web_searches) values
     ((now() at time zone 'Asia/Manila')::date - 2, 'anthropic', 'claude-haiku-5-5', 'price_check', $1, 1, 41000, 2600, 5),
     ((now() at time zone 'Asia/Manila')::date - 6, 'anthropic', 'claude-haiku-5-5', 'price_check', $1, 1, 38000, 2400, 5),
     ((now() at time zone 'Asia/Manila')::date - 1, 'anthropic', 'claude-haiku-5-5', 'reply', $2, 18, 13000, 7600, 0),
     ((now() at time zone 'Asia/Manila')::date, 'resend', '', 'email', '00000000-0000-0000-0000-000000000000', 12, 0, 0, 0),
     ((now() at time zone 'Asia/Manila')::date - 3, 'resend', '', 'email', '00000000-0000-0000-0000-000000000000', 31, 0, 0, 0)`,
  [SAMPLE, PRIME],
);
await q(`insert into public.api_budgets (provider, balance_usd, balance_at, spent_before_usd, low_at_usd, updated_by) values ('anthropic', 25, now() - interval '9 days', 0.05, 5, $1)`, [MARIA]);

const tables: Record<string, unknown[]> = {};
const names = await q<{ t: string }>(`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`);
const SKIP = new Set(["audit_logs", "rate_limit_counters", "anon_rate_limits", "meta_deletion_requests", "external_searches"]);
for (const { t } of names) {
  if (SKIP.has(t)) continue;
  tables[t] = (await one<{ rows: unknown[] }>(`select coalesce(json_agg(row_to_json(x)), '[]'::json) as rows from public."${t}" x`)).rows;
}
const users = await q(`select id, email, last_sign_in_at, raw_user_meta_data as user_metadata, email_confirmed_at from auth.users order by id`);

const publicIds = (await q<{ id: string }>(`select id from public.properties where is_public and status in ('available', 'reserved') order by created_at desc`)).map((r) => r.id);
const rpc: Record<string, unknown> = {
  admin_dashboard: (await one<{ d: unknown }>(`select public.admin_dashboard($1) as d`, [MARIA])).d,
  admin_counts: (await one<{ d: unknown }>(`select public.admin_counts($1) as d`, [MARIA])).d,
  admin_accounts: (await one<{ d: unknown }>(`select coalesce(json_agg(a), '[]'::json) as d from public.admin_accounts($1) a`, [MARIA])).d,
  get_listing: Object.fromEntries(await Promise.all(publicIds.map(async (p) => [p, await as(db, MARIA, () => q(`select * from public.get_listing($1)`, [p]))]))),
  get_listing_media: Object.fromEntries(await Promise.all(publicIds.map(async (p) => [p, await as(db, MARIA, () => q(`select * from public.get_listing_media($1)`, [p]))]))),
  search_listings: await as(db, MARIA, () => q(`select * from public.search_listings(null, null, null, 60)`)),
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), me: MARIA, business: SAMPLE, users, tables, rpc }, (_k, v) => (typeof v === "bigint" ? Number(v) : v)));
const counts = Object.entries(tables).filter(([, r]) => r.length).map(([t, r]) => `${t} ${r.length}`).join(", ");
console.log(`Wrote ${OUT}\n${counts}`);
