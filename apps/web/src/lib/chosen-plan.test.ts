import { describe, expect, it } from "vitest";
import { afterSetupPath, isPlanCode } from "./chosen-plan";

describe("the plan picked before signing up", () => {
  it("is one of the four plans and nothing else", () => {
    for (const ok of ["free", "basic", "pro", "agency"]) expect(isPlanCode(ok)).toBe(true);
    for (const bad of ["Pro", "enterprise", "", " pro", "pro#x", null, undefined, 3]) expect(isPlanCode(bad)).toBe(false);
  });

  it("opens Billing on a paid plan, and the dashboard otherwise", () => {
    expect(afterSetupPath("pro")).toBe("/app/billing?plan=pro#plans");
    expect(afterSetupPath("agency")).toBe("/app/billing?plan=agency#plans");
    expect(afterSetupPath("free")).toBe("/app?notice=welcome");
    expect(afterSetupPath(undefined)).toBe("/app?notice=welcome");
    expect(afterSetupPath("//evil.example")).toBe("/app?notice=welcome");
  });
});
