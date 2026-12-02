/**
 * Signing in with a username, for people who don't use email. The sign-in
 * service only knows email addresses, so a username account is stored under a
 * made-up address at LOGIN_DOMAIN, which receives no mail. Only the app owner
 * creates these accounts, and only the owner can set their passwords, since no
 * reset email could ever arrive.
 */

/** Nothing is ever sent to this domain. */
export const LOGIN_DOMAIN = "login.myhomeseller.ai";

/** 3 to 30 characters: letters, numbers, dots, dashes and underscores, starting and ending with a letter or number. */
const USERNAME = /^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/;

/** A typed username, lower-cased and trimmed, or null if it isn't one. */
export function cleanUsername(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().toLowerCase();
  return USERNAME.test(name) ? name : null;
}

export const usernameEmail = (username: string) => `${username}@${LOGIN_DOMAIN}`;

/** The username behind an account's address, or null for a real email. */
export function usernameOf(email: string | null | undefined): string | null {
  if (!email) return null;
  const at = email.toLowerCase().lastIndexOf(`@${LOGIN_DOMAIN}`);
  return at > 0 && email.length === at + LOGIN_DOMAIN.length + 1 ? email.slice(0, at).toLowerCase() : null;
}

/** What the sign-in form was given, as the address to sign in with: an email stays as typed, a username becomes its address. */
export function loginEmail(typed: string): string {
  const value = typed.trim();
  if (value.includes("@")) return value;
  const username = cleanUsername(value);
  return username ? usernameEmail(username) : value;
}

/** Whether what the admin typed to confirm names this account: its email, or its username. */
export function sameLogin(typed: string, email: string | null | undefined): boolean {
  const value = typed.trim().toLowerCase();
  if (!value || !email) return false;
  return value === email.toLowerCase() || value === usernameOf(email);
}

/** How an account's sign-in reads on screen: "Username: boss", or the email itself. */
export function loginLabel(email: string | null | undefined): string {
  const username = usernameOf(email);
  return username ? `Username: ${username}` : (email ?? "No email");
}
