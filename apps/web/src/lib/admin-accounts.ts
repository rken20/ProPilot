/**
 * The app admin's Accounts screen: the shapes it shows and the small rules that
 * don't need the database, so they can be unit-tested.
 */

export type AccountBusiness = {
  id: string;
  name: string;
  role: string;
  member_status: string;
  restricted: boolean;
  /** When MyHomeSeller verified this seller, and the admin's note on what was checked. */
  verified_at: string | null;
  verified_note: string | null;
  plan_code: string;
  plan_name: string;
  period_end: string | null;
  listings: number;
  /** Nobody else owns it, so deleting this person deletes the business too. */
  sole_owner: boolean;
};

export type Account = {
  user_id: string;
  email: string | null;
  full_name: string;
  status: string;
  is_superadmin: boolean;
  signed_up: string;
  last_sign_in: string | null;
  businesses: AccountBusiness[];
};

export type AdminCounts = {
  people: number;
  new_people_7d: number;
  signed_in_7d: number;
  restricted: number;
  businesses: number;
  listings: number;
  public_listings: number;
  plans: Record<string, number>;
};

const manila = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** A moment as a calendar date in Manila, "2026-11-24": what a date field holds. */
export function manilaDate(at: Date): string {
  return manila.format(at);
}

/** The date a plan change form starts on: the day the current plan ends, or a month from today. */
export function defaultUntil(periodEnd: string | null, now: Date): string {
  if (periodEnd && new Date(periodEnd) > now)
    return manilaDate(new Date(periodEnd));
  return manilaDate(new Date(now.getTime() + 30 * 86_400_000));
}

/** A typed end date the database will take: a real date, after today, within five years. */
export function validUntil(value: string, now: Date): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value)
    return false;
  const today = manilaDate(now);
  const limit = manilaDate(new Date(now.getTime() + 5 * 365 * 86_400_000));
  return value >= today && value <= limit;
}

/** People paying, or on a plan that was given: every business not on Free. */
export function paidBusinesses(plans: Record<string, number>): number {
  return Object.entries(plans).reduce(
    (n, [code, count]) => (code === "free" ? n : n + count),
    0,
  );
}

/** What the screen says after an action, by the notice in the address. */
export const ACCOUNT_NOTICES: Record<
  string,
  { tone: "success" | "error"; text: string; textTl: string }
> = {
  verified: {
    tone: "success",
    text: "Marked as a verified seller. Their public pages show the mark now.",
    textTl: "Na-mark na bilang verified seller. Makikita na ang mark sa public pages nila.",
  },
  unverified: {
    tone: "success",
    text: "Verified mark removed.",
    textTl: "Inalis na ang verified mark.",
  },
  "verify-failed": {
    tone: "error",
    text: "Couldn't change the verified mark. Note what you checked, then try again.",
    textTl: "Hindi nabago ang verified mark. Isulat kung ano ang chineck mo, tapos subukan ulit.",
  },
  "plan-saved": {
    tone: "success",
    text: "Plan changed.",
    textTl: "Napalitan na ang plan.",
  },
  "plan-failed": {
    tone: "error",
    text: "Couldn't change the plan. Check the plan and the end date, then try again.",
    textTl:
      "Hindi napalitan ang plan. I-check ang plan at end date, tapos subukan ulit.",
  },
  "bad-date": {
    tone: "error",
    text: "Choose an end date after today and within five years.",
    textTl:
      "Pumili ng end date na pagkatapos ng araw na ito at sa loob ng limang taon.",
  },
  restricted: {
    tone: "success",
    text: "Account restricted. They can't open their business, and a business only they own is off public pages.",
    textTl:
      "Na-restrict na ang account. Hindi nila mabubuksan ang business nila, at wala sa public pages ang business na sila lang ang owner.",
  },
  unrestricted: {
    tone: "success",
    text: "Restriction lifted.",
    textTl: "Inalis na ang restriction.",
  },
  "restrict-failed": {
    tone: "error",
    text: "Couldn't change the restriction. Try again.",
    textTl: "Hindi nabago ang restriction. Subukan ulit.",
  },
  deleted: {
    tone: "success",
    text: "Account deleted.",
    textTl: "Na-delete na ang account.",
  },
  "admin-email-mismatch": {
    tone: "error",
    text: "The email or username you typed doesn't match the account, so they weren't made an admin.",
    textTl: "Hindi tugma sa account ang email o username na tinype mo, kaya hindi sila ginawang admin.",
  },
  "email-mismatch": {
    tone: "error",
    text: "The email or username you typed doesn't match the account, so nothing was deleted.",
    textTl:
      "Hindi tugma sa account ang email na tinype mo, kaya walang na-delete.",
  },
  "delete-failed": {
    tone: "error",
    text: "Couldn't delete the account. Nothing was removed.",
    textTl: "Hindi na-delete ang account. Walang natanggal.",
  },
  "signin-left": {
    tone: "error",
    text: "Their business data was deleted, but the sign-in itself couldn't be removed. Press Delete on the account again to finish.",
    textTl:
      "Na-delete na ang business data nila, pero hindi natanggal ang sign-in mismo. Pindutin ulit ang Delete sa account para matapos.",
  },
  "files-left": {
    tone: "error",
    text: "Account deleted, but some photo files couldn't be removed from storage. They are no longer linked from anywhere.",
    textTl:
      "Na-delete na ang account, pero may ilang photo file na hindi natanggal sa storage. Wala na itong link kahit saan.",
  },
  "login-created": {
    tone: "success",
    text: "Sign-in created. They can log in at myhomeseller.ai/login with the username and the password you typed.",
    textTl: "Nagawa na ang sign-in. Makaka-log in na sila sa myhomeseller.ai/login gamit ang username at ang password na tinype mo.",
  },
  "login-partial": {
    tone: "error",
    text: "The sign-in was created, but adding it to your business or making it an admin didn't finish. Find the account below and do that step there.",
    textTl: "Nagawa na ang sign-in, pero hindi natapos ang pag-add sa business mo o ang paggawa nitong admin. Hanapin ang account sa ibaba at doon gawin.",
  },
  "login-name": { tone: "error", text: "Type the person's name (at least 2 letters).", textTl: "I-type ang pangalan ng tao (hindi bababa sa 2 letra)." },
  "login-username": {
    tone: "error",
    text: "A username is 3 to 30 letters or numbers, with no spaces. Dots, dashes and underscores are fine in the middle.",
    textTl: "3 hanggang 30 letra o numero ang username, walang space. Pwede ang tuldok, dash at underscore sa gitna.",
  },
  "login-password": { tone: "error", text: "The password needs at least 10 characters.", textTl: "Hindi bababa sa 10 characters dapat ang password." },
  "login-mismatch": { tone: "error", text: "The two passwords don't match. Nothing was changed.", textTl: "Hindi magkapareho ang dalawang password. Walang nabago." },
  "login-taken": { tone: "error", text: "That username is already taken. Pick another.", textTl: "May gumagamit na ng username na iyan. Pumili ng iba." },
  "login-seats": {
    tone: "error",
    text: "That business has no team seat free on its plan, so the sign-in wasn't created. Untick the business, or free a seat first.",
    textTl: "Wala nang bakanteng team seat ang business na iyan sa plan nito, kaya hindi nagawa ang sign-in. I-untick ang business, o magbakante muna ng seat.",
  },
  "login-failed": { tone: "error", text: "Couldn't create the sign-in. Nothing was changed. Try again.", textTl: "Hindi nagawa ang sign-in. Walang nabago. Subukan ulit." },
  "password-set": { tone: "success", text: "New password set. Tell them the new one; the old one no longer works.", textTl: "Na-set na ang bagong password. Sabihin sa kanila ang bago; hindi na gagana ang luma." },
  "password-failed": { tone: "error", text: "Couldn't set the password. Nothing was changed. Try again.", textTl: "Hindi na-set ang password. Walang nabago. Subukan ulit." },
  "admin-added": {
    tone: "success",
    text: "They're an app admin now, and we emailed them. They'll see the admin screens under Settings.",
    textTl: "App admin na sila, at na-email na namin sila. Makikita nila ang admin screens sa Settings.",
  },
  "admin-removed": {
    tone: "success",
    text: "Admin access removed, and we emailed them. Their own business is untouched.",
    textTl: "Inalis na ang admin access, at na-email na namin sila. Hindi nagalaw ang sarili nilang business.",
  },
  "admin-failed": {
    tone: "error",
    text: "Couldn't change admin access. Nothing was changed. Try again.",
    textTl: "Hindi nabago ang admin access. Walang nabago. Subukan ulit.",
  },
  "admin-restricted": {
    tone: "error",
    text: "That account is restricted. Lift the restriction first, then make them an admin.",
    textTl: "Naka-restrict ang account na iyan. Alisin muna ang restriction, tapos gawin silang admin.",
  },
  "admin-not-allowed": {
    tone: "error",
    text: "Only the app owner can add or remove admins, and not on their own account.",
    textTl: "Ang app owner lang ang pwedeng magdagdag o mag-alis ng admins, at hindi sa sarili niyang account.",
  },
  "not-allowed": {
    tone: "error",
    text: "That can't be done to your own account or another app admin's.",
    textTl:
      "Hindi iyan pwedeng gawin sa sarili mong account o sa account ng ibang app admin.",
  },
};
