import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { appSay } from "@/lib/lang-server";
import { agreeToTerms } from "./support/actions";

/**
 * Shown at the top of the app until the person agrees to the Terms in force:
 * to people who joined before there were any, to people who signed up with
 * Google, and to everyone again when the Terms change in a way that matters.
 */
export async function TermsNotice() {
  const say = await appSay();
  const link = "font-semibold text-grape-700 underline underline-offset-2";
  return (
    <section aria-label={say("Terms of Use", "Terms of Use")} className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[1.25rem] border border-grape-100 bg-tile-sky p-4">
      <p className="min-w-0 flex-1 basis-72 text-sm text-ink/90">
        {say("Please read and agree to our", "Pakibasa at i-agree ang aming")}{" "}
        <Link href="/terms" target="_blank" className={link}>
          Terms of Use
        </Link>{" "}
        {say("and", "at")}{" "}
        <Link href="/privacy" target="_blank" className={link}>
          Privacy Policy
        </Link>
        {say(". They cover plans, refunds, listing rules and how your data is handled.", ". Saklaw nito ang plans, refunds, listing rules at kung paano hinahawakan ang data mo.")}
      </p>
      <form action={agreeToTerms}>
        <SubmitButton pendingText={say("Saving…", "Sine-save…")}>{say("I agree", "Sang-ayon ako")}</SubmitButton>
      </form>
    </section>
  );
}
