import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { Logo } from "@/components/logo";
import { SiteLangToggle } from "@/components/site-lang-toggle";
import { Alert, buttonClass, cx } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { sayIn } from "@/lib/lang";
import { siteLang } from "@/lib/lang-server";
import { PlanCards } from "../_home/plan-cards";
import { choosePlan } from "./actions";

export const metadata: Metadata = {
  title: "Choose your plan · MyHomeSeller",
  description: "Pick the MyHomeSeller plan that fits you: Free, Basic, Pro or Agency. Start free with no card; paid plans are paid by GCash.",
  alternates: { canonical: "/plans" },
};

/**
 * Step two of getting the app: pick a plan, then create an account. Public.
 * Picking a plan charges nothing; a paid plan is paid by GCash from Billing
 * after the account exists.
 */
export default async function PlansPage({ searchParams }: PageProps<"/plans">) {
  const lang = await siteLang();
  const say = sayIn(lang);
  const [params, user] = await Promise.all([searchParams, getUser().catch(() => null)]);
  const installing = params.installed === "1";
  const steps = [say("Get the app", "Kunin ang app"), say("Choose your plan", "Pumili ng plan"), say("Create your account", "Gumawa ng account")];

  return (
    <div className="min-h-svh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" aria-label="MyHomeSeller home">
          <Logo />
        </Link>
        <Link href={user ? "/app" : "/login"} className={buttonClass("ghost", "min-h-11")}>
          {user ? "Open MyHomeSeller" : "Log In"}
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        {user ? null : (
          <ol className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm" aria-label={say("Steps", "Mga hakbang")}>
            {steps.map((label, i) => (
              <li key={label} className="flex items-center gap-2" aria-current={i === 1 ? "step" : undefined}>
                <span
                  className={cx(
                    "grid size-7 place-items-center rounded-full text-xs font-extrabold",
                    i === 0 ? "bg-tile-mint text-brand-700" : i === 1 ? "bg-frame-1 text-white" : "bg-white text-muted ring-1 ring-line",
                  )}
                >
                  {i === 0 ? <Check className="size-4" aria-hidden /> : i + 1}
                </span>
                <span className={cx(i === 1 ? "font-bold text-ink" : "text-muted")}>{label}</span>
                {i < 2 ? <span aria-hidden className="ml-1 h-px w-6 bg-line" /> : null}
              </li>
            ))}
          </ol>
        )}

        {installing ? (
          <div className="mb-6">
            <Alert tone="success">
              {say(
                "MyHomeSeller is installing on this device. You'll find it with your other apps in a moment. While it does, choose your plan.",
                "Ini-install na ang MyHomeSeller sa device na ito. Maya-maya, makikita mo na ito kasama ng ibang apps mo. Habang naghihintay, pumili ng plan.",
              )}
            </Alert>
          </div>
        ) : null}

        <div className="max-w-2xl">
          <h1 className="text-[2rem] leading-[1.1] font-extrabold tracking-tight text-balance sm:text-[2.6rem]">Choose Your Plan</h1>
          <p className="mt-3 text-lg text-muted">
            {user
              ? say("Pick a plan to open it in Billing. You pay by GCash there.", "Pumili ng plan para buksan ito sa Billing. Doon ka magbabayad via GCash.")
              : say(
                  "Pick one, then create your account. Nothing is charged here: a paid plan is paid by GCash after you sign up, and starts when we confirm the payment.",
                  "Pumili ng isa, tapos gumawa ng account. Walang sisingilin dito: babayaran via GCash ang paid plan pagkatapos mong mag-sign up, at magsisimula ito kapag na-confirm na namin ang bayad.",
                )}
          </p>
        </div>

        <PlanCards say={say} choose={choosePlan} className="mt-8" />

        <p className="mt-6 text-sm text-muted">
          {say(
            "You can change plans any time in Billing. Until a payment is confirmed, your account is on Free.",
            "Pwede kang magpalit ng plan kahit kailan sa Billing. Hangga't hindi pa confirmed ang bayad, nasa Free ang account mo.",
          )}
        </p>

        <div className="mt-8 flex justify-center">
          <SiteLangToggle lang={lang} />
        </div>
      </main>
    </div>
  );
}
