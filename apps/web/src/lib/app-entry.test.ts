import { describe, expect, it } from "vitest";
import { APP_START, signedOutEntry } from "./app-entry";

describe("opening the installed app while signed out", () => {
  it("starts at the dashboard, marked as the installed app", () => {
    expect(APP_START).toBe("/app?from=installed");
  });

  it("sends a first-timer to choose a plan, and someone who has signed in here before to sign in", () => {
    expect(signedOutEntry("/app", "installed", false)).toBe("/plans");
    expect(signedOutEntry("/app", "installed", true)).toBe("/login");
  });

  it("sends everyone else to sign in, as before", () => {
    expect(signedOutEntry("/app", null, false)).toBe("/login");
    expect(signedOutEntry("/app/billing", "installed", false)).toBe("/login");
    expect(signedOutEntry("/admin", "other", false)).toBe("/login");
  });
});
