/**
 * The legal pages' shared facts. Changing the Terms in a way people should
 * agree to again means a new TERMS_VERSION: everyone is then asked once, in
 * the app, and the version and time they agreed are saved on their profile.
 */

/** Who operates MyHomeSeller (owner's decision, 11 Dec 2026). */
export const OPERATOR = "MyHomeSeller AI";

/** The date of the Terms people agree to, as YYYY-MM-DD. */
export const TERMS_VERSION = "2026-12-11";
export const TERMS_UPDATED = "11 December 2026";

export const LEGAL_PAGES = [
  { href: "/terms", label: "Terms of Use" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/rules", label: "Listing rules" },
  { href: "/refunds", label: "Refunds" },
] as const;

/** Whether a profile has agreed to the Terms in force. */
export const agreedToTerms = (termsVersion: string | null | undefined) => termsVersion === TERMS_VERSION;

/** Where people write to us, when one is set up. Never a secret: it is shown on public pages. */
export function contactEmail(env: Record<string, string | undefined> = process.env): string | null {
  const v = (env.SUPPORT_EMAIL ?? env.PRIVACY_CONTACT_EMAIL ?? "").trim();
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v) && v.length <= 254 ? v : null;
}
