import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => null }));

const { ERROR_REF, logAppError, tidyErrorMessage, tidyPath } = await import("./error-log");
const { TERMS_VERSION, agreedToTerms, contactEmail } = await import("./legal");

describe("what the error log keeps of an error", () => {
  it("keeps the error's own words on one line", () => {
    expect(tidyErrorMessage(new Error("relation \"leads\"\n  does not exist"))).toBe('relation "leads" does not exist');
    expect(tidyErrorMessage("plain text")).toBe("plain text");
    expect(tidyErrorMessage({ odd: true })).toBe("Unknown error");
    expect(tidyErrorMessage("   ")).toBe("Unknown error");
  });

  it("drops email addresses and long values such as keys and tokens", () => {
    const out = tidyErrorMessage("Could not email maria@example.test with key sk-ant-api03-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA and token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc");
    expect(out).toBe("Could not email [email] with key [long value] and token [long value]");
  });

  it("stops at 1,000 characters", () => {
    expect(tidyErrorMessage("word ".repeat(500))).toHaveLength(1000);
  });

  it("keeps a page's path but not its query, which can carry tokens and what someone typed", () => {
    expect(tidyPath("/app/leads?search=Juan%20dela%20Cruz&token=abc")).toBe("/app/leads");
    expect(tidyPath("/reset-password#access_token=secret")).toBe("/reset-password");
    expect(tidyPath("https://evil.example/x")).toBeNull();
    expect(tidyPath("")).toBeNull();
    expect(tidyPath(null)).toBeNull();
  });

  it("recognises its own references", () => {
    expect(ERROR_REF.test("MH-7A2F9C")).toBe(true);
    expect(ERROR_REF.test("MH-7a2f9c")).toBe(false);
    expect(ERROR_REF.test("MH-7A2F9C<script>")).toBe(false);
  });

  it("never throws when the log can't be written", async () => {
    await expect(logAppError({ source: "server", message: new Error("boom") })).resolves.toBeNull();
  });
});

describe("the terms in force", () => {
  it("are dated, and only that version counts as agreed", () => {
    expect(TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(agreedToTerms(TERMS_VERSION)).toBe(true);
    expect(agreedToTerms("2020-01-01")).toBe(false);
    expect(agreedToTerms(null)).toBe(false);
  });

  it("show a support address only when a real one is set", () => {
    expect(contactEmail({ SUPPORT_EMAIL: " help@example.test " })).toBe("help@example.test");
    expect(contactEmail({ PRIVACY_CONTACT_EMAIL: "privacy@example.test" })).toBe("privacy@example.test");
    expect(contactEmail({ SUPPORT_EMAIL: "not an email" })).toBeNull();
    expect(contactEmail({})).toBeNull();
  });
});
