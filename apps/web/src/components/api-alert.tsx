import Link from "next/link";
import type { AiBudget } from "@/lib/api-budget";
import { php } from "@/lib/api-prices";

const time = (iso: string) => new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const pesos = (usd: number) => `₱${Math.round(php(usd)).toLocaleString("en-PH")}`;

/**
 * Shown to MyHomeSeller admins when the AI service has stopped (no credit, or a
 * bad key) or its credit is running low. Renders nothing when all is well.
 */
export function ApiAlert({ budget, link = true }: { budget: AiBudget; link?: boolean }) {
  const more = link ? (
    <>
      {" "}
      <Link href="/admin/usage" className="font-bold underline underline-offset-2">
        Open API usage
      </Link>
    </>
  ) : null;
  if (budget.problem === "credit") {
    return (
      <p role="alert" className="mb-5 rounded-[1.25rem] bg-red-50 px-4 py-3 text-sm text-red-900 ring-1 ring-red-200">
        <strong>The AI has stopped: the Anthropic credit is used up.</strong> Every AI feature is off for every account
        {budget.problemSince ? ` since ${time(budget.problemSince)}` : ""}. Add credit in the Anthropic Console, under Billing. The AI starts again by itself with the next call.
        {more}
      </p>
    );
  }
  if (budget.problem === "key") {
    return (
      <p role="alert" className="mb-5 rounded-[1.25rem] bg-red-50 px-4 py-3 text-sm text-red-900 ring-1 ring-red-200">
        <strong>The AI has stopped: Anthropic is refusing the API key.</strong> Every AI feature is off for every account
        {budget.problemSince ? ` since ${time(budget.problemSince)}` : ""}. Check that ANTHROPIC_API_KEY in Vercel is the current key and that the key is switched on in the Anthropic Console.
        {more}
      </p>
    );
  }
  if (budget.left?.low) {
    return (
      <p role="status" className="mb-5 rounded-[1.25rem] bg-amber-50 px-4 py-3 text-sm text-amber-950 ring-1 ring-amber-200">
        <strong>AI credit is running low.</strong> About ${budget.left.leftUsd.toFixed(2)} ({pesos(budget.left.leftUsd)}) is left by the app&apos;s count. Add credit in the Anthropic Console, under Billing, then enter the new balance.
        {more}
      </p>
    );
  }
  return null;
}
