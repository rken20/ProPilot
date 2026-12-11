/**
 * A plain-words check of one business's account, for support: what would stop
 * it working, and what is about to. Pure, so Admin and the tests share it.
 */

export type HealthFacts = {
  restricted: boolean;
  /** The plan in force now. */
  planCode: string;
  planName: string;
  /** When the paid period ends or ended; null when the business never paid. */
  periodEnd: string | null;
  /** Whether the plan in force includes AI. */
  ai: boolean;
  facebookPages: number;
  listings: number;
  /** Monthly allowances that are used up, by name ("AI replies"). */
  usedUp: string[];
  /** Monthly allowances that are nearly used up. */
  runningLow: string[];
  errors7d: number;
  openRequests: number;
};

export type HealthFlag = { level: "problem" | "warning" | "ok"; text: string };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric" });

export function accountHealth(f: HealthFacts, now = new Date()): HealthFlag[] {
  const flags: HealthFlag[] = [];
  if (f.restricted) flags.push({ level: "problem", text: "The account is restricted: its listings are hidden and it is treated as Free." });

  if (f.periodEnd) {
    const daysLeft = Math.ceil((new Date(f.periodEnd).getTime() - now.getTime()) / 86_400_000);
    if (daysLeft <= 0 && f.planCode === "free") flags.push({ level: "warning", text: `The paid plan ended on ${day(f.periodEnd)}. The account is on Free until the next payment.` });
    else if (daysLeft > 0 && daysLeft <= 5) flags.push({ level: "warning", text: `The ${f.planName} plan ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}, on ${day(f.periodEnd)}.` });
  }

  if (f.ai && f.facebookPages === 0) flags.push({ level: "warning", text: "No Facebook Page is connected, so the AI can't answer Messenger. It still answers on listing pages." });
  if (f.listings === 0) flags.push({ level: "warning", text: "No listings yet." });
  for (const name of f.usedUp) flags.push({ level: "problem", text: `${name}: this month's allowance is used up.` });
  for (const name of f.runningLow) flags.push({ level: "warning", text: `${name}: this month's allowance is nearly used up.` });
  if (f.errors7d > 0) flags.push({ level: "warning", text: `${f.errors7d} error${f.errors7d === 1 ? "" : "s"} recorded for this account in the last 7 days.` });
  if (f.openRequests > 0) flags.push({ level: "warning", text: `${f.openRequests} support request${f.openRequests === 1 ? "" : "s"} still open.` });

  return flags.length ? flags : [{ level: "ok", text: "No problems found." }];
}
