import { describe, expect, it } from "vitest";
import { apiProblem, costUsd, estimateLeft, sumUsd, toUsageRow, totalsByKey, type UsageRow } from "./api-prices";

const row = (over: Partial<UsageRow>): UsageRow => ({ provider: "anthropic", model: "claude-haiku-5-5", key: "reply", calls: 1, errors: 0, input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, web_searches: 0, ...over });

describe("what AI usage costs", () => {
  it("prices tokens, cached tokens and web searches at the cost sheet's rates", () => {
    expect(costUsd(row({ input_tokens: 1_000_000 }))).toBeCloseTo(0.1);
    expect(costUsd(row({ output_tokens: 1_000_000 }))).toBeCloseTo(0.5);
    expect(costUsd(row({ cache_read_tokens: 1_000_000 }))).toBeCloseTo(0.01);
    expect(costUsd(row({ cache_write_tokens: 1_000_000 }))).toBeCloseTo(0.125);
    expect(costUsd(row({ web_searches: 5 }))).toBeCloseTo(0.05);
    // A typical price check from the cost sheet: about ₱3.40.
    expect(costUsd(row({ input_tokens: 40_000, output_tokens: 2_500, web_searches: 5 }))! * 61.5).toBeCloseTo(3.398, 2);
  });

  it("doesn't guess a price for a model it doesn't know, and charges nothing for emails", () => {
    expect(costUsd(row({ model: "some-new-model", input_tokens: 1000 }))).toBeNull();
    expect(costUsd(row({ model: "some-new-model" }))).toBe(0);
    expect(costUsd(row({ provider: "resend", model: "" }))).toBe(0);
  });

  it("adds rows up by key across models, and marks what it couldn't price", () => {
    const totals = totalsByKey([
      row({ key: "reply", calls: 2, input_tokens: 2000, output_tokens: 400, cache_read_tokens: 5000 }),
      row({ key: "reply", model: "some-new-model", calls: 1, errors: 1, input_tokens: 900 }),
      row({ key: "ask", calls: 1, output_tokens: 600 }),
      row({ key: "email", provider: "resend", model: "", calls: 9 }),
    ]);
    const reply = totals.find((t) => t.key === "reply")!;
    expect(reply).toMatchObject({ calls: 3, errors: 1, tokensIn: 7900, tokensOut: 400, unpriced: true });
    expect(reply.usd).toBeCloseTo((2000 * 0.1 + 400 * 0.5 + 5000 * 0.01) / 1_000_000);
    expect(totals.map((t) => t.key).sort()).toEqual(["ask", "reply"]);
    expect(sumUsd(totals)).toBeCloseTo(reply.usd + 0.0003);
    expect(totalsByKey([row({ key: "email", provider: "resend", model: "", calls: 9 })], "resend")[0]).toMatchObject({ calls: 9, usd: 0 });
  });

  it("reads the database's numbers, which arrive as text", () => {
    expect(toUsageRow({ provider: "anthropic", model: "m", key: "k", calls: "3", input_tokens: "12000000000", errors: null })).toMatchObject({ calls: 3, input_tokens: 12_000_000_000, errors: 0, web_searches: 0 });
  });
});

describe("the credit that's left", () => {
  const budget = { balanceUsd: 20, balanceAt: "2026-12-11T00:00:00Z", spentBeforeUsd: 3, lowAtUsd: 5 };

  it("is the balance entered, less what was counted afterwards", () => {
    expect(estimateLeft(budget, 3)).toEqual({ leftUsd: 20, spentSinceUsd: 0, low: false, empty: false });
    expect(estimateLeft(budget, 10)).toMatchObject({ leftUsd: 13, spentSinceUsd: 7, low: false });
  });

  it("warns at the owner's own level and never goes below zero", () => {
    expect(estimateLeft(budget, 18)).toMatchObject({ leftUsd: 5, low: true, empty: false });
    expect(estimateLeft(budget, 40)).toMatchObject({ leftUsd: 0, low: true, empty: true });
  });

  it("says nothing until a balance has been entered", () => {
    expect(estimateLeft({ ...budget, balanceUsd: null }, 10)).toBeNull();
  });
});

describe("why the AI service refused a call", () => {
  const err = (status: number, message: string) => Object.assign(new Error(message), { status });

  it("spots used-up credit and a bad key: the two the owner must fix", () => {
    expect(apiProblem(err(400, "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."))).toBe("credit");
    expect(apiProblem(err(401, "invalid x-api-key"))).toBe("key");
    expect(apiProblem(err(401, "authentication_error"))).toBe("key");
  });

  it("leaves ordinary failures alone", () => {
    expect(apiProblem(err(529, "Overloaded"))).toBeNull();
    expect(apiProblem(err(429, "rate limit"))).toBeNull();
    expect(apiProblem(err(400, "messages: at least one message is required"))).toBeNull();
    expect(apiProblem(new Error("Request timed out."))).toBeNull();
    expect(apiProblem(null)).toBeNull();
  });
});
