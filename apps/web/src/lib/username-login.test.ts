import { describe, expect, it } from "vitest";
import { LOGIN_DOMAIN, cleanUsername, loginEmail, loginLabel, sameLogin, usernameEmail, usernameOf } from "./username-login";

describe("username sign-in", () => {
  it("takes plain usernames and nothing else", () => {
    expect(cleanUsername("  Boss.Ken ")).toBe("boss.ken");
    expect(cleanUsername("sir_ed-2")).toBe("sir_ed-2");
    for (const bad of ["ab", "a".repeat(31), ".boss", "boss.", "boss ken", "boss@x", "boss/..", "", 5, null]) expect(cleanUsername(bad)).toBeNull();
  });

  it("turns a username into its sign-in address and back", () => {
    expect(usernameEmail("boss")).toBe(`boss@${LOGIN_DOMAIN}`);
    expect(usernameOf(`boss@${LOGIN_DOMAIN}`)).toBe("boss");
    expect(usernameOf(`Boss@${LOGIN_DOMAIN.toUpperCase()}`)).toBe("boss");
    expect(usernameOf("boss@gmail.com")).toBeNull();
    expect(usernameOf(`boss@${LOGIN_DOMAIN}.evil.example`)).toBeNull();
    expect(usernameOf(`@${LOGIN_DOMAIN}`)).toBeNull();
    expect(usernameOf(null)).toBeNull();
  });

  it("signs in with an email as typed, or a username's address", () => {
    expect(loginEmail(" ana@example.test ")).toBe("ana@example.test");
    expect(loginEmail("Boss")).toBe(`boss@${LOGIN_DOMAIN}`);
    // Not a username: left alone, so the form's own check turns it away.
    expect(loginEmail("not a name")).toBe("not a name");
  });

  it("lets an admin confirm an account by its email or its username", () => {
    expect(sameLogin("ANA@example.test", "ana@example.test")).toBe(true);
    expect(sameLogin("boss", `boss@${LOGIN_DOMAIN}`)).toBe(true);
    expect(sameLogin(`boss@${LOGIN_DOMAIN}`, `boss@${LOGIN_DOMAIN}`)).toBe(true);
    expect(sameLogin("ana", "ana@example.test")).toBe(false);
    expect(sameLogin("", `boss@${LOGIN_DOMAIN}`)).toBe(false);
    expect(sameLogin("boss", null)).toBe(false);
  });

  it("shows a username account by its username", () => {
    expect(loginLabel(`boss@${LOGIN_DOMAIN}`)).toBe("Username: boss");
    expect(loginLabel("ana@example.test")).toBe("ana@example.test");
    expect(loginLabel(null)).toBe("No email");
  });
});
