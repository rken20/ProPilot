import { describe, expect, it } from "vitest";
import { accountHealth, type HealthFacts } from "./account-health";

const NOW = new Date("2026-12-11T04:00:00Z");
const fine: HealthFacts = { restricted: false, planCode: "pro", planName: "Pro", periodEnd: "2027-01-05T00:00:00Z", ai: true, facebookPages: 1, listings: 4, usedUp: [], runningLow: [], errors7d: 0, openRequests: 0 };
const texts = (f: Partial<HealthFacts>) => accountHealth({ ...fine, ...f }, NOW).map((x) => `${x.level}: ${x.text}`);

describe("the account health check", () => {
  it("says so when nothing is wrong", () => {
    expect(accountHealth(fine, NOW)).toEqual([{ level: "ok", text: "No problems found." }]);
  });

  it("puts what stops the account working first, as a problem", () => {
    const flags = accountHealth({ ...fine, restricted: true, usedUp: ["AI replies"] }, NOW);
    expect(flags.map((f) => f.level)).toEqual(["problem", "problem"]);
    expect(flags[0]!.text).toContain("restricted");
    expect(flags[1]!.text).toBe("AI replies: this month's allowance is used up.");
  });

  it("warns when a plan is about to end, and says when it ended", () => {
    expect(texts({ periodEnd: "2026-12-13T04:00:00Z" })).toEqual(["warning: The Pro plan ends in 2 days, on 13 Dec 2026."]);
    expect(texts({ periodEnd: "2026-12-12T03:00:00Z" })[0]).toContain("ends in 1 day,");
    expect(texts({ planCode: "free", planName: "Free", ai: false, periodEnd: "2026-12-01T00:00:00Z" })).toEqual([
      "warning: The paid plan ended on 1 Dec 2026. The account is on Free until the next payment.",
    ]);
  });

  it("says nothing about dates for an account that never paid", () => {
    expect(texts({ planCode: "free", planName: "Free", ai: false, periodEnd: null })).toEqual(["ok: No problems found."]);
  });

  it("notices a missing Page only where the AI would use it", () => {
    expect(texts({ facebookPages: 0 })[0]).toContain("No Facebook Page is connected");
    expect(texts({ facebookPages: 0, ai: false, planCode: "free", planName: "Free", periodEnd: null })).toEqual(["ok: No problems found."]);
  });

  it("counts errors and open requests in plain words", () => {
    expect(texts({ errors7d: 1, openRequests: 2, runningLow: ["Ask MyHomeSeller"], listings: 0 })).toEqual([
      "warning: No listings yet.",
      "warning: Ask MyHomeSeller: this month's allowance is nearly used up.",
      "warning: 1 error recorded for this account in the last 7 days.",
      "warning: 2 support requests still open.",
    ]);
  });
});
