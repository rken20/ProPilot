import { siteSay } from "@/lib/lang-server";
import { GoogleButton } from "@/components/google-button";
import Link from "next/link";
import { cookies } from "next/headers";
import { PLANS } from "@/app/_home/plan-cards";
import { PLAN_COOKIE, isPlanCode } from "@/lib/chosen-plan";
import { safeNext } from "@/lib/form";
import { SignUpForm } from "../forms";

export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  const say = await siteSay();
  const next = typeof sp.next === "string" ? safeNext(sp.next) : undefined;
  // The plan picked on the Choose a plan page, if they came that way.
  const picked = (await cookies()).get(PLAN_COOKIE)?.value;
  const plan = isPlanCode(picked) ? PLANS.find((p) => p.code === picked) : undefined;
  return (
    <>
      <h1 className="font-display mb-2 text-[2rem] leading-tight font-medium">Create your account</h1>
      {plan ? (
        <p className="mb-6 rounded-2xl bg-tile-sky px-4 py-3 text-sm text-ink">
          <span className="font-bold">
            {say("Your plan:", "Plan mo:")} {plan.name}, {plan.price} {say("a month.", "kada buwan.")}
          </span>{" "}
          {plan.code === "free"
            ? say("No card needed.", "Hindi kailangan ng card.")
            : say(
                "Create your account first, then pay by GCash. You're on Free until we confirm the payment.",
                "Gumawa muna ng account, tapos magbayad via GCash. Nasa Free ka hangga't hindi pa namin na-confirm ang bayad.",
              )}{" "}
          <Link href="/plans" className="font-semibold text-grape-700 underline underline-offset-2">
            {say("Change plan", "Palitan ang plan")}
          </Link>
        </p>
      ) : (
        <p className="mb-6 text-sm text-muted">{say("For property owners and agents. Start free, no card needed.", "Para sa mga property owner at agent. Libre magsimula, hindi kailangan ng card.")}</p>
      )}
      <GoogleButton next={next} />
      <SignUpForm next={next} />
    </>
  );
}
