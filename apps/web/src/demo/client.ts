/**
 * The demo's stand-in for the database. In the no-login demo build
 * (NEXT_PUBLIC_DEMO=1) the three Supabase clients return this instead: it
 * answers the app's queries from data.json, a made-up business built by
 * packages/db-tests/scripts/demo-seed.ts, and quietly ignores every write.
 * Nothing here reaches a network, and none of it is in the real app's bundle.
 *
 * It speaks just enough of the Supabase query language for the screens to
 * render: select with nested tables, the filters the app uses, order, limit,
 * counts, and the database functions the pages call.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

type Row = Record<string, unknown>;
type Data = {
  generatedAt: string;
  me: string;
  business: string;
  users: Array<{ id: string; email: string; last_sign_in_at: string | null; user_metadata: Row; email_confirmed_at: string | null }>;
  tables: Record<string, Row[]>;
  rpc: Record<string, unknown>;
};

/**
 * The sample data was built at one moment; the demo is opened later. Every
 * date in it moves forward by the time since, so "2 hours ago" stays 2 hours ago.
 */
function shifted(data: Data): Data {
  const built = new Date(data.generatedAt).getTime();
  const delta = Date.now() - built;
  const days = Math.round(delta / 86_400_000);
  const stamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      if (stamp.test(v)) {
        const t = new Date(v).getTime();
        return Number.isNaN(t) ? v : new Date(t + delta).toISOString();
      }
      if (day.test(v)) {
        const t = new Date(`${v}T00:00:00Z`).getTime();
        return Number.isNaN(t) ? v : new Date(t + days * 86_400_000).toISOString().slice(0, 10);
      }
      return v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Row).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(data) as Data;
}

/**
 * Read from disk on first use rather than imported, so the sample data is in no
 * bundle of the real site (which imports this file but never calls it). The demo
 * build runs from apps/web, as `next start` and the tests do.
 */
let cached: Data | null = null;
const data = (): Data => (cached ??= shifted(JSON.parse(readFileSync(path.join(process.cwd(), "src", "demo", "data.json"), "utf8")) as Data));

/** The sample owner, signed in throughout the demo, and her business. */
export const demoUserId = () => data().me;
export const demoBusinessId = () => data().business;

// ---------------------------------------------------------------------------
// Nested tables: `business_members.select("role, businesses(name)")`
// ---------------------------------------------------------------------------

/** The column on a row that points at one row of another table, when the table's name doesn't say it plainly. */
const ONE: Record<string, { table: string; column: string; key?: string }> = {
  credit_packs: { table: "credit_packs", column: "pack_code", key: "code" },
  businesses: { table: "businesses", column: "business_id" },
  properties: { table: "properties", column: "property_id" },
  prospects: { table: "prospects", column: "prospect_id" },
  plans: { table: "plans", column: "plan_id" },
  messenger_conversations: { table: "messenger_conversations", column: "conversation_id" },
  facebook_posts: { table: "facebook_posts", column: "facebook_post_id" },
  video_ads: { table: "video_ads", column: "video_ad_id" },
  facebook_pages: { table: "facebook_pages", column: "page_row_id" },
};
/** Columns that point at a person. */
const PERSON = new Set(["assigned_to", "created_by", "user_id", "buyer_id", "submitted_by", "reviewed_by", "approved_by", "connected_by", "invited_by", "taken_over_by", "responded_by", "decided_by", "actor", "sent_by", "matched_by", "verified_by", "updated_by", "assigned_agent_id"]);
/** The column on the other table's rows that points back at this table. */
const BACK: Record<string, string> = {
  businesses: "business_id",
  properties: "property_id",
  prospects: "prospect_id",
  plans: "plan_id",
  messenger_conversations: "conversation_id",
  facebook_posts: "facebook_post_id",
  video_ads: "video_ad_id",
  profiles: "user_id",
};

type Embed = { key: string; rel: string; hint?: string; inner: boolean; sub: string };

function splitTop(select: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < select.length; i++) {
    const c = select[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      out.push(select.slice(start, i));
      start = i + 1;
    }
  }
  out.push(select.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

function embedsOf(select: string | undefined): { embeds: Embed[]; aliases: Array<[string, string]> } {
  const embeds: Embed[] = [];
  const aliases: Array<[string, string]> = [];
  for (const token of splitTop(select ?? "*")) {
    const open = token.indexOf("(");
    if (open === -1) {
      const m = /^(\w+):(\w+)$/.exec(token);
      if (m) aliases.push([m[1]!, m[2]!]);
      continue;
    }
    const head = token.slice(0, open);
    const sub = token.slice(open + 1, token.lastIndexOf(")"));
    const m = /^(?:(\w+):)?(\w+)((?:!\w+)*)$/.exec(head.trim());
    if (!m) continue;
    const marks = (m[3] ?? "").split("!").filter(Boolean);
    embeds.push({ key: m[1] ?? m[2]!, rel: m[2]!, hint: marks.find((x) => x !== "inner" && x !== "left"), inner: marks.includes("inner"), sub });
  }
  return { embeds, aliases };
}

function related(table: string, e: Embed, row: Row): Row | Row[] | null {
  const tables = data().tables;
  // `assignee:assigned_to(full_name)`: the nested name is a column that points at a person.
  if (PERSON.has(e.rel) && e.rel in row) return (tables.profiles ?? []).find((p) => p.id === row[e.rel]) ?? null;
  // `profiles!prospects_assigned_to_fkey(full_name)`: the hint names the column.
  if (e.hint) {
    const column = e.hint.replace(new RegExp(`^${table}_`), "").replace(/_fkey$/, "");
    if (column in row) return (tables[e.rel] ?? []).find((r) => r.id === row[column]) ?? null;
    const back = e.hint.replace(new RegExp(`^${e.rel}_`), "").replace(/_fkey$/, "");
    return (tables[e.rel] ?? []).filter((r) => r[back] === row.id);
  }
  const target = tables[e.rel];
  if (!target) {
    console.warn(`[demo] no table for nested "${e.rel}" under "${table}"`);
    return null;
  }
  const one = ONE[e.rel];
  if (one && one.column in row) return target.find((r) => r[one.key ?? "id"] === row[one.column]) ?? null;
  if (e.rel === "profiles") {
    const column = ["user_id", "created_by", "assigned_to"].find((c) => c in row);
    if (column) return target.find((r) => r.id === row[column]) ?? null;
  }
  // Tables keyed by another table's id (subscriptions, agent_settings, seller_verifications: one row per business).
  const back = BACK[table];
  if (back && target.length && back in target[0]!) {
    const rows = target.filter((r) => r[back] === (row.id ?? row[back]));
    const single = !("id" in target[0]!) && ["subscriptions", "agent_settings", "seller_verifications", "business_integrations", "meta_ad_connections", "listing_floors"].includes(e.rel);
    return single ? (rows[0] ?? null) : rows;
  }
  if (!target.length) return [];
  console.warn(`[demo] don't know how "${e.rel}" hangs off "${table}"`);
  return null;
}

function shape(table: string, rows: Row[], select: string | undefined): Row[] {
  const { embeds, aliases } = embedsOf(select);
  if (!embeds.length && !aliases.length) return rows.map((r) => ({ ...r }));
  const out: Row[] = [];
  for (const row of rows) {
    const copy: Row = { ...row };
    for (const [alias, column] of aliases) copy[alias] = row[column];
    let keep = true;
    for (const e of embeds) {
      const found = related(table, e, row);
      const value = Array.isArray(found) ? shape(e.rel, found, e.sub) : found ? shape(e.rel, [found], e.sub)[0]! : null;
      if (e.inner && (value === null || (Array.isArray(value) && !value.length))) keep = false;
      copy[e.key] = value;
    }
    if (keep) out.push(copy);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

type Test = (row: Row) => boolean;
const at = (row: Row, path: string): unknown => {
  const [column, ...json] = path.split(/->>?/);
  let v: unknown = row;
  for (const part of column!.split(".")) v = v && typeof v === "object" && !Array.isArray(v) ? (v as Row)[part] : undefined;
  for (const key of json) v = v && typeof v === "object" ? (v as Row)[key.replace(/^'|'$/g, "")] : undefined;
  return v;
};
const same = (a: unknown, b: unknown) => (a === b ? true : a == null || b == null ? false : String(a) === String(b));
const cmp = (a: unknown, b: unknown) => (typeof a === "number" && typeof b === "number" ? a - b : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
const pattern = (p: string) => new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".")}$`, "i");
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : String(v).replace(/^\(|\)$/g, "").split(",").map((s) => s.trim().replace(/^"|"$/g, "")));

function test(column: string, op: string, value: unknown): Test {
  switch (op) {
    case "eq":
      return (r) => same(at(r, column), value);
    case "neq":
      return (r) => !same(at(r, column), value);
    case "is":
      return (r) => (value === null || value === "null" ? at(r, column) == null : at(r, column) === (value === "true" ? true : value === "false" ? false : value));
    case "in":
      return (r) => listOf(value).some((v) => same(at(r, column), v));
    case "gt":
      return (r) => at(r, column) != null && cmp(at(r, column), value) > 0;
    case "gte":
      return (r) => at(r, column) != null && cmp(at(r, column), value) >= 0;
    case "lt":
      return (r) => at(r, column) != null && cmp(at(r, column), value) < 0;
    case "lte":
      return (r) => at(r, column) != null && cmp(at(r, column), value) <= 0;
    case "like":
    case "ilike":
      return (r) => pattern(String(value)).test(String(at(r, column) ?? ""));
    case "cs":
    case "contains":
      return (r) => {
        const have = at(r, column);
        return Array.isArray(have) && listOf(value).every((v) => have.some((h) => same(h, v)));
      };
    case "ov":
    case "overlaps":
      return (r) => {
        const have = at(r, column);
        return Array.isArray(have) && listOf(value).some((v) => have.some((h) => same(h, v)));
      };
    default:
      console.warn(`[demo] filter "${op}" isn't known; it lets every row through`);
      return () => true;
  }
}

/** `a.eq.1,b.is.null,and(c.gt.2,d.lt.5)`: any one of them. */
function anyOf(expr: string): Test {
  const one = (part: string): Test => {
    const group = /^(and|or)\((.*)\)$/.exec(part);
    if (group) {
      const tests = splitTop(group[2]!).map(one);
      return group[1] === "and" ? (r) => tests.every((t) => t(r)) : (r) => tests.some((t) => t(r));
    }
    const [column, op, ...rest] = part.split(".");
    if (op === "not") {
      const inner = test(column!, rest[0]!, rest.slice(1).join("."));
      return (r) => !inner(r);
    }
    return test(column!, op!, rest.join("."));
  };
  const tests = splitTop(expr).map(one);
  return (r) => tests.some((t) => t(r));
}

// ---------------------------------------------------------------------------
// The query builder
// ---------------------------------------------------------------------------

type Result = { data: unknown; error: null | { message: string; code?: string }; count: number | null; status: number; statusText: string };
const ok = (data: unknown, count: number | null = null): Result => ({ data, error: null, count, status: 200, statusText: "OK" });

class Query implements PromiseLike<Result> {
  private tests: Array<{ path: string; test: Test }> = [];
  private orders: Array<{ column: string; ascending: boolean }> = [];
  private max: number | null = null;
  private skip = 0;
  private selected: string | undefined;
  private counting = false;
  private head = false;
  private one: "single" | "maybe" | null = null;
  private writing: "insert" | "update" | "upsert" | "delete" | null = null;
  private written: Row[] = [];

  constructor(private table: string) {}

  select(columns?: string, options?: { count?: string; head?: boolean }) {
    this.selected = columns;
    if (options?.count) this.counting = true;
    if (options?.head) this.head = true;
    return this;
  }
  // Writes are accepted and forgotten: the demo never changes.
  insert(rows: Row | Row[]) {
    this.writing = "insert";
    this.written = (Array.isArray(rows) ? rows : [rows]).map((r, i) => ({ id: `demo-${Date.now()}-${i}`, created_at: new Date().toISOString(), ...r }));
    return this;
  }
  upsert(rows: Row | Row[]) {
    return this.insert(rows);
  }
  update() {
    this.writing = "update";
    return this;
  }
  delete() {
    this.writing = "delete";
    return this;
  }

  private where(column: string, op: string, value: unknown) {
    this.tests.push({ path: column, test: test(column, op, value) });
    return this;
  }
  eq(c: string, v: unknown) {
    return this.where(c, "eq", v);
  }
  neq(c: string, v: unknown) {
    return this.where(c, "neq", v);
  }
  is(c: string, v: unknown) {
    return this.where(c, "is", v);
  }
  in(c: string, v: unknown[]) {
    return this.where(c, "in", v);
  }
  gt(c: string, v: unknown) {
    return this.where(c, "gt", v);
  }
  gte(c: string, v: unknown) {
    return this.where(c, "gte", v);
  }
  lt(c: string, v: unknown) {
    return this.where(c, "lt", v);
  }
  lte(c: string, v: unknown) {
    return this.where(c, "lte", v);
  }
  like(c: string, v: string) {
    return this.where(c, "like", v);
  }
  ilike(c: string, v: string) {
    return this.where(c, "ilike", v);
  }
  contains(c: string, v: unknown) {
    return this.where(c, "contains", v);
  }
  overlaps(c: string, v: unknown) {
    return this.where(c, "overlaps", v);
  }
  filter(c: string, op: string, v: unknown) {
    return this.where(c, op, v);
  }
  not(c: string, op: string, v: unknown) {
    const inner = test(c, op, v);
    this.tests.push({ path: c, test: (r) => !inner(r) });
    return this;
  }
  or(expr: string) {
    this.tests.push({ path: "", test: anyOf(expr) });
    return this;
  }
  match(values: Row) {
    for (const [c, v] of Object.entries(values)) this.where(c, "eq", v);
    return this;
  }
  order(column: string, options?: { ascending?: boolean }) {
    this.orders.push({ column, ascending: options?.ascending !== false });
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  range(from: number, to: number) {
    this.skip = from;
    this.max = to - from + 1;
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }
  returns() {
    return this;
  }
  throwOnError() {
    return this;
  }
  abortSignal() {
    return this;
  }

  private run(): Result {
    if (this.writing) {
      const rows = this.writing === "insert" ? this.written : [];
      if (this.selected === undefined) return ok(null);
      return ok(this.one ? (rows[0] ?? null) : rows);
    }
    const source = data().tables[this.table];
    if (!source) {
      console.warn(`[demo] no sample table "${this.table}"`);
      return ok(this.one ? null : [], this.counting ? 0 : null);
    }
    let rows = shape(this.table, source, this.selected);
    for (const { path, test: keep } of this.tests) {
      const first = path.split(".")[0]!;
      const nested = path.includes(".") && rows.some((r) => Array.isArray(r[first]));
      if (nested) {
        // A filter on a nested list narrows that list, as the real database does.
        rows = rows.map((r) => ({ ...r, [first]: (r[first] as Row[]).filter((child) => keep({ [first]: child } as Row)) }));
      } else rows = rows.filter(keep);
    }
    for (const { column, ascending } of [...this.orders].reverse()) {
      rows = [...rows].sort((a, b) => {
        const [x, y] = [at(a, column), at(b, column)];
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        return ascending ? cmp(x, y) : cmp(y, x);
      });
    }
    const total = rows.length;
    if (this.skip) rows = rows.slice(this.skip);
    if (this.max !== null) rows = rows.slice(0, this.max);
    const count = this.counting ? total : null;
    if (this.head) return ok(null, count);
    if (this.one === "single") return rows.length === 1 ? ok(rows[0], count) : { data: null, error: { message: "no single row", code: "PGRST116" }, count, status: 406, statusText: "Not Acceptable" };
    if (this.one === "maybe") return ok(rows[0] ?? null, count);
    return ok(rows, count);
  }

  then<A = Result, B = never>(resolve?: ((value: Result) => A | PromiseLike<A>) | null, reject?: ((reason: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    try {
      return Promise.resolve(this.run()).then(resolve, reject);
    } catch (e) {
      return Promise.reject(e).then(resolve, reject);
    }
  }
}

// ---------------------------------------------------------------------------
// Database functions
// ---------------------------------------------------------------------------

function rpcResult(name: string, args: Row): unknown {
  const d = data();
  const saved = d.rpc;
  const byListing = (key: string) => (saved[key] as Record<string, unknown[]> | undefined)?.[String(args.p_id)] ?? [];
  switch (name) {
    case "admin_dashboard":
    case "admin_counts":
      return saved[name];
    case "admin_accounts": {
      const all = (saved.admin_accounts as Row[]) ?? [];
      const q = String(args.p_search ?? "").trim().toLowerCase();
      return q ? all.filter((a) => JSON.stringify(a).toLowerCase().includes(q)) : all;
    }
    case "my_support_requests":
      return (d.tables.support_requests ?? [])
        .filter((r) => r.user_id === d.me)
        .sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))
        .map((r) => ({ ref: r.ref, created_at: r.created_at, category: r.category, message: r.message, status: r.status, resolved_at: r.resolved_at }));
    case "api_usage_by": {
      // The same sums the database function makes: by model and one more thing.
      const by = String(args.p_by ?? "all");
      const sums = new Map<string, Row>();
      const fields = ["calls", "errors", "input_tokens", "output_tokens", "cache_read_tokens", "cache_write_tokens", "web_searches"];
      for (const u of d.tables.api_usage ?? []) {
        if ((args.p_from && String(u.day) < String(args.p_from)) || (args.p_to && String(u.day) > String(args.p_to))) continue;
        const key = by === "feature" ? String(u.feature) : by === "business" ? String(u.business_id) : by === "day" ? String(u.day) : "";
        const id = `${u.provider}|${u.model}|${key}`;
        const sum = sums.get(id) ?? { provider: u.provider, model: u.model, key, ...Object.fromEntries(fields.map((f) => [f, 0])) };
        for (const f of fields) sum[f] = Number(sum[f]) + Number(u[f] ?? 0);
        sums.set(id, sum);
      }
      return [...sums.values()];
    }
    case "get_listing":
    case "get_listing_media":
      return byListing(name);
    case "search_listings": {
      const all = (saved.search_listings as Row[]) ?? [];
      const q = String(args.p_query ?? "").trim().toLowerCase();
      const max = typeof args.p_max_price === "number" ? args.p_max_price : null;
      return all.filter(
        (l) =>
          (!q || `${l.name} ${l.location} ${l.description ?? ""}`.toLowerCase().includes(q)) &&
          (!args.p_type || l.type === args.p_type) &&
          (max === null || Number(l.price_minor) <= max),
      );
    }
    case "ai_credit_balance":
      return (d.tables.ai_credit_lots ?? []).filter((l) => l.business_id === args.p_business).reduce((sum, l) => sum + Number(l.remaining ?? 0), 0);
    case "business_facebook_pages":
      return (d.tables.facebook_pages ?? []).filter((p) => p.business_id === args.p_business_id).map((p) => ({ ...p, page_token_enc: null }));
    case "consume_rate_limit":
    case "consume_anon_rate_limit":
      return true;
    case "claim_plan_grants":
      return 0;
    case "my_google_connection":
    case "my_app_conversations":
    case "my_app_messages":
      return [];
    default:
      // Everything else changes something: accepted and forgotten.
      return null;
  }
}

class Rpc implements PromiseLike<Result> {
  private one = false;
  constructor(
    private name: string,
    private args: Row,
  ) {}
  single() {
    this.one = true;
    return this;
  }
  maybeSingle() {
    this.one = true;
    return this;
  }
  select() {
    return this;
  }
  eq() {
    return this;
  }
  order() {
    return this;
  }
  limit() {
    return this;
  }
  then<A = Result, B = never>(resolve?: ((value: Result) => A | PromiseLike<A>) | null, reject?: ((reason: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    const value = rpcResult(this.name, this.args);
    return Promise.resolve(ok(this.one && Array.isArray(value) ? (value[0] ?? null) : value)).then(resolve, reject);
  }
}

// ---------------------------------------------------------------------------
// Sign-in, files, live updates
// ---------------------------------------------------------------------------

/** A sample listing's photo path ends in the name of one of the stock photos in public/images. */
export function demoMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const file = path.split("/").pop() ?? "";
  const stock = /^\d+-(.+\.webp)$/.exec(file)?.[1];
  return stock ? `/images/${stock}` : null;
}

function userOf(id: string) {
  const u = data().users.find((x) => x.id === id);
  if (!u) return null;
  return { id: u.id, email: u.email, user_metadata: u.user_metadata ?? {}, app_metadata: {}, aud: "authenticated", created_at: data().generatedAt, last_sign_in_at: u.last_sign_in_at, email_confirmed_at: u.email_confirmed_at };
}
const refused = { data: { user: null, session: null }, error: { message: "This is a demo: nothing is saved or sent.", status: 400 } };

const auth = {
  getUser: async () => ({ data: { user: userOf(demoUserId()) }, error: null }),
  getClaims: async () => ({ data: { claims: { sub: demoUserId(), email: userOf(demoUserId())?.email } }, error: null }),
  getSession: async () => ({ data: { session: { user: userOf(demoUserId()), access_token: "demo" } }, error: null }),
  onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  signOut: async () => ({ error: null }),
  signInWithPassword: async () => refused,
  signInWithOAuth: async () => ({ data: { url: null, provider: "" }, error: refused.error }),
  signUp: async () => refused,
  updateUser: async () => refused,
  resetPasswordForEmail: async () => ({ data: null, error: null }),
  exchangeCodeForSession: async () => refused,
  admin: {
    getUserById: async (id: string) => ({ data: { user: userOf(id) }, error: null }),
    listUsers: async () => ({ data: { users: data().users.map((u) => userOf(u.id)) }, error: null }),
    createUser: async () => refused,
    updateUserById: async () => refused,
    deleteUser: async () => ({ data: null, error: null }),
  },
};

const storage = {
  from: () => ({
    getPublicUrl: (path: string) => ({ data: { publicUrl: demoMediaUrl(path) ?? "" } }),
    createSignedUrl: async (path: string) => ({ data: { signedUrl: demoMediaUrl(path) ?? "" }, error: null }),
    createSignedUploadUrl: async () => ({ data: null, error: refused.error }),
    uploadToSignedUrl: async () => ({ data: null, error: refused.error }),
    upload: async () => ({ data: null, error: refused.error }),
    download: async () => ({ data: null, error: refused.error }),
    remove: async () => ({ data: [], error: null }),
    list: async () => ({ data: [], error: null }),
  }),
};

/** Live updates: a channel that never says anything. */
function channel() {
  const c = { on: () => c, subscribe: () => c, unsubscribe: async () => "ok", send: async () => "ok", track: async () => "ok" };
  return c;
}

export function demoClient() {
  return {
    from: (table: string) => new Query(table),
    rpc: (name: string, args: Row = {}) => new Rpc(name, args),
    auth,
    storage,
    channel,
    removeChannel: async () => "ok",
    removeAllChannels: async () => [],
    getChannels: () => [],
  };
}
