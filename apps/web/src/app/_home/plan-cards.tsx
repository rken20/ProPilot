import { CircleCheck } from "lucide-react";
import { Icon3d, type Icon3dName } from "@/components/icon-3d";
import { SubmitButton } from "@/components/submit-button";
import { cx } from "@/components/ui";
import type { PlanCode } from "@/lib/chosen-plan";
import type { Say } from "@/lib/lang";

/** The plans as the Billing page sells them (prices match the plans table). */
type Pair = [english: string, taglish: string];
export const PLANS: Array<{ code: PlanCode; name: string; for: Pair; price: string; icon: Icon3dName; tile: string; lines: Pair[] }> = [
  { code: "free", name: "Free", for: ["To try it out", "Para masubukan"], price: "₱0", icon: "key", tile: "bg-white", lines: [["Listings with public pages", "Listings na may public pages"], ["Inquiries, Leads and inbox", "Inquiries, Leads at inbox"], ["1 team member, no AI", "1 team member, walang AI"]] },
  { code: "basic", name: "Basic", for: ["Property owners", "Para sa property owners"], price: "₱499", icon: "house", tile: "bg-tile-mint", lines: [["AI replies, up to 3,000 a month", "AI replies, hanggang 3,000 kada buwan"], ["Buyer Finder: 5 buyers a month", "Buyer Finder: 5 buyers kada buwan"], ["Lead scoring and AI writing", "Lead scoring at AI writing"], ["Price comparison: 2 checks a month", "Price comparison: 2 checks kada buwan"], ["2 team members", "2 team members"]] },
  { code: "pro", name: "Pro", for: ["Agents", "Para sa mga agent"], price: "₱999", icon: "rocket", tile: "bg-tile-lavender", lines: [["AI replies, up to 6,000 a month", "AI replies, hanggang 6,000 kada buwan"], ["Buyer Finder: 20 buyers a month", "Buyer Finder: 20 buyers kada buwan"], ["Video Ad Maker: 10 video ads a month", "Video Ad Maker: 10 video ads kada buwan"], ["Follow-up Assistant for quiet leads", "Follow-up Assistant para sa mga tahimik na lead"], ["Price comparison: 5 checks a month", "Price comparison: 5 checks kada buwan"], ["5 team members", "5 team members"]] },
  { code: "agency", name: "Agency", for: ["Brokerages and teams", "Para sa brokerages at teams"], price: "₱2,499", icon: "trophy", tile: "bg-tile-peach", lines: [["AI replies, up to 15,000 a month", "AI replies, hanggang 15,000 kada buwan"], ["Buyer Finder: 60 buyers a month", "Buyer Finder: 60 buyers kada buwan"], ["Video Ad Maker: 30 video ads a month", "Video Ad Maker: 30 video ads kada buwan"], ["Follow-up Assistant for quiet leads", "Follow-up Assistant para sa mga tahimik na lead"], ["Price comparison: 20 checks a month", "Price comparison: 20 checks kada buwan"], ["15 team members", "15 team members"]] },
];

/**
 * The four plans as cards. On the home page they only inform; on the Choose a
 * plan page each has a button (`choose`), which remembers the plan and moves on
 * to sign-up.
 */
export function PlanCards({ say, choose, className }: { say: Say; choose?: (form: FormData) => Promise<void>; className?: string }) {
  return (
    <ul className={cx("grid gap-4 sm:grid-cols-2 xl:grid-cols-4", className)}>
      {PLANS.map((p) => (
        <li key={p.name} className="pp-bounce flex flex-col overflow-hidden rounded-[1.5rem] border border-line bg-white shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-3 bg-frame-1 px-5 py-3 text-white">
            <div>
              <h3 className="text-lg font-extrabold tracking-tight">{p.name}</h3>
              <p className="text-xs font-semibold text-white/70">{say(...p.for)}</p>
            </div>
            <Icon3d name={p.icon} size={40} />
          </div>
          <div className={`flex flex-1 flex-col p-5 ${p.tile}`}>
            <p>
              <span className="text-3xl font-extrabold tabular-nums">{p.price}</span>
              <span className="text-muted"> / month</span>
            </p>
            <ul className="mt-4 flex-1 space-y-2 text-[15px]">
              {p.lines.map((l) => (
                <li key={l[0]} className="flex gap-2">
                  <CircleCheck className="mt-0.5 size-4.5 shrink-0 text-brand-600" aria-hidden />
                  <span>{say(...l)}</span>
                </li>
              ))}
            </ul>
            {choose ? (
              <form action={choose} className="mt-5">
                <input type="hidden" name="plan" value={p.code} />
                <SubmitButton variant={p.code === "free" ? "secondary" : "primary"} className="min-h-12 w-full" pendingText="One moment…">
                  {p.code === "free" ? "Start Free" : `Choose ${p.name}`}
                </SubmitButton>
              </form>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
