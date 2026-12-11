/**
 * What the outside services charge, and how the usage counter turns counts
 * into money. Pure, so Admin and the tests share it. The prices are the ones in
 * the cost sheet ("Prices & sources"): change them in both places together.
 */

/** Pesos per US dollar, for showing estimates in pesos. The services bill in dollars. */
export const USD_TO_PHP = 61.5;

type TokenPrice = { input: number; output: number; cacheRead: number; cacheWrite: number };

/** US dollars per million tokens, by model. */
export const MODEL_PRICES: Array<{ match: RegExp; price: TokenPrice }> = [
  { match: /haiku-5-5/, price: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 } },
];

/** US dollars per web search the AI runs. */
export const WEB_SEARCH_USD = 10 / 1000;

/** Emails a month before the email service starts charging. */
export const FREE_EMAILS_A_MONTH = 3000;

export type UsageRow = {
  provider: string;
  model: string;
  key: string;
  calls: number;
  errors: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  web_searches: number;
};

/** Database rows arrive with big numbers as text. */
export function toUsageRow(r: Record<string, unknown>): UsageRow {
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    provider: String(r.provider ?? ""),
    model: String(r.model ?? ""),
    key: String(r.key ?? ""),
    calls: n(r.calls),
    errors: n(r.errors),
    input_tokens: n(r.input_tokens),
    output_tokens: n(r.output_tokens),
    cache_read_tokens: n(r.cache_read_tokens),
    cache_write_tokens: n(r.cache_write_tokens),
    web_searches: n(r.web_searches),
  };
}

/** What a row of AI usage cost in US dollars, or null when the model's price isn't known here. */
export function costUsd(row: UsageRow): number | null {
  if (row.provider !== "anthropic") return 0;
  const price = MODEL_PRICES.find((m) => m.match.test(row.model))?.price;
  if (!price) return row.input_tokens + row.output_tokens + row.cache_read_tokens + row.cache_write_tokens + row.web_searches === 0 ? 0 : null;
  return (
    (row.input_tokens * price.input + row.output_tokens * price.output + row.cache_read_tokens * price.cacheRead + row.cache_write_tokens * price.cacheWrite) / 1_000_000 +
    row.web_searches * WEB_SEARCH_USD
  );
}

export type UsageTotal = { key: string; calls: number; errors: number; tokensIn: number; tokensOut: number; searches: number; usd: number; unpriced: boolean };

/** Rows that share a key (a feature, a business, a day) added up across models. */
export function totalsByKey(rows: UsageRow[], provider = "anthropic"): UsageTotal[] {
  const out = new Map<string, UsageTotal>();
  for (const row of rows) {
    if (row.provider !== provider) continue;
    const t = out.get(row.key) ?? { key: row.key, calls: 0, errors: 0, tokensIn: 0, tokensOut: 0, searches: 0, usd: 0, unpriced: false };
    const cost = costUsd(row);
    t.calls += row.calls;
    t.errors += row.errors;
    t.tokensIn += row.input_tokens + row.cache_read_tokens + row.cache_write_tokens;
    t.tokensOut += row.output_tokens;
    t.searches += row.web_searches;
    if (cost === null) t.unpriced = true;
    else t.usd += cost;
    out.set(row.key, t);
  }
  return [...out.values()];
}

export const sumUsd = (totals: UsageTotal[]) => totals.reduce((n, t) => n + t.usd, 0);

export type Budget = { balanceUsd: number | null; balanceAt: string | null; spentBeforeUsd: number; lowAtUsd: number };

/**
 * What is probably left of a prepaid balance: the balance the owner read off
 * the service's billing page, less what the app has counted since. Null until
 * a balance has been entered. An estimate: the service's own page is the truth.
 */
export function estimateLeft(budget: Budget, spentAllTimeUsd: number): { leftUsd: number; spentSinceUsd: number; low: boolean; empty: boolean } | null {
  if (budget.balanceUsd === null) return null;
  const spentSinceUsd = Math.max(0, spentAllTimeUsd - budget.spentBeforeUsd);
  const leftUsd = Math.max(0, budget.balanceUsd - spentSinceUsd);
  return { leftUsd, spentSinceUsd, low: leftUsd <= budget.lowAtUsd, empty: leftUsd <= 0 };
}

/**
 * Why the AI service refused a call, when it is something only the owner can
 * fix: the prepaid credit is used up, or the key is wrong or switched off.
 * Null for everything else (busy, a bad request, a timeout).
 */
export function apiProblem(err: unknown): "credit" | "key" | null {
  const status = typeof err === "object" && err !== null && "status" in err ? Number((err as { status?: unknown }).status) : 0;
  const message = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (/credit balance is too low/i.test(message)) return "credit";
  if (status === 401 || /invalid x-api-key|authentication_error/i.test(message)) return "key";
  return null;
}

export const php = (usd: number) => usd * USD_TO_PHP;
