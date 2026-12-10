import { describe, expect, it } from "vitest";
import { sayIn } from "./lang";
import { isTourKey, tiersFor, tourSteps, toursDue } from "./tour";

const say = sayIn("english");
const plan = { name: "Pro", aiReplies: 6000, homeFinderBuyers: 20, videoAds: 10, priceChecks: 0, teamMembers: 5 };
const ctx = { firstName: "Maria", plan, canManage: true, canAddProperty: true };
const targets = (steps: ReturnType<typeof tourSteps>) => steps.map((s) => s.target ?? "-");

describe("which tours are due", () => {
  it("counts each plan's features cumulatively", () => {
    expect(tiersFor("free")).toEqual([]);
    expect(tiersFor("basic")).toEqual(["basic"]);
    expect(tiersFor("pro")).toEqual(["basic", "pro"]);
    expect(tiersFor("agency")).toEqual(["basic", "pro", "agency"]);
  });

  it("shows a new person the welcome tour and their plan's features", () => {
    expect(toursDue("pro", [])).toEqual({ welcome: true, tiers: ["basic", "pro"] });
    expect(toursDue("free", [])).toEqual({ welcome: true, tiers: [] });
  });

  it("after an upgrade, shows only what's new", () => {
    expect(toursDue("pro", ["welcome", "basic"])).toEqual({ welcome: false, tiers: ["pro"] });
    expect(toursDue("agency", ["welcome", "basic"])).toEqual({ welcome: false, tiers: ["pro", "agency"] });
  });

  it("shows nothing once everything was seen, or after a downgrade", () => {
    expect(toursDue("pro", ["welcome", "basic", "pro"])).toEqual({ welcome: false, tiers: [] });
    expect(toursDue("basic", ["welcome", "basic", "pro"])).toEqual({ welcome: false, tiers: [] });
  });

  it("replays everything the plan has when asked", () => {
    expect(toursDue("pro", ["welcome", "basic", "pro"], true)).toEqual({ welcome: true, tiers: ["basic", "pro"] });
  });

  it("accepts only known tour names", () => {
    expect(["welcome", "agency", "admin", 3].map(isTourKey)).toEqual([true, true, false, false]);
  });
});

describe("the steps", () => {
  it("is empty when nothing is due", () => {
    expect(tourSteps({ welcome: false, tiers: [] }, ctx, say)).toEqual([]);
  });

  it("walks a new Free user round the app, with nothing about AI", () => {
    const steps = tourSteps({ welcome: true, tiers: [] }, { ...ctx, plan: { ...plan, name: "Free" } }, say);
    expect(targets(steps)).toEqual(["-", "nav-properties", "add-property", "nav-pipeline", "nav-inbox", "nav-settings", "get-app", "-"]);
    expect(steps[0]!.title).toBe("Welcome to MyHomeSeller, Maria!");
    expect(JSON.stringify(steps)).not.toMatch(/\bAI\b/);
  });

  it("folds the AI into the Leads and Messages stops for a new paid user, then shows the plan's tools", () => {
    const steps = tourSteps({ welcome: true, tiers: ["basic", "pro"] }, ctx, say);
    expect(targets(steps)).toEqual(["-", "nav-properties", "add-property", "nav-pipeline", "nav-inbox", "nav-settings", "get-app", "-", "ask", "follow-ups", "marketing", "-", "-"]);
    expect(steps.find((s) => s.target === "nav-inbox")!.body).toContain("6,000 replies a month");
    expect(steps.find((s) => s.target === "nav-pipeline")!.body).toContain("Hot, Warm or Cold");
  });

  it("shows only the new plan's features after an upgrade, with its real allowances", () => {
    const agency = { name: "Agency", aiReplies: 15000, homeFinderBuyers: 60, videoAds: 30, priceChecks: 20, teamMembers: 15 };
    const steps = tourSteps({ welcome: false, tiers: ["agency"] }, { ...ctx, plan: agency }, say);
    expect(steps[0]!.title).toBe("You're on Agency now, Maria!");
    expect(targets(steps)).toEqual(["-", "pricing", "-", "-"]);
    expect(steps[1]!.body).toContain("20 checks a month");
    expect(steps[2]!.body).toBe("Up to 15 people, 15,000 AI replies and 60 Buyer Finder buyers a month.");
  });

  it("leaves owner-only steps out for agents", () => {
    const steps = tourSteps({ welcome: true, tiers: ["basic", "pro"] }, { ...ctx, canManage: false, canAddProperty: false }, say);
    expect(targets(steps)).not.toContain("add-property");
    expect(steps.some((s) => s.title === "AI negotiation")).toBe(false);
  });

  it("has a Taglish version", () => {
    const steps = tourSteps({ welcome: true, tiers: [] }, ctx, sayIn("taglish"));
    expect(steps[0]!.title).toBe("Welcome sa MyHomeSeller, Maria!");
  });
});
