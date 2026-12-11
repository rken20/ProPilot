import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalSection as Section, LegalShell, legalLink, legalList } from "@/components/legal";
import { TERMS_UPDATED, contactEmail } from "@/lib/legal";

export const metadata: Metadata = { title: "Refund and cancellation policy · MyHomeSeller", alternates: { canonical: "/refunds" } };

/** The owner's refund rule (11 Dec 2026): no refunds once a payment is confirmed; cancel anytime and keep the plan to the end of the paid month. */
export default function RefundsPage() {
  const contact = contactEmail();
  return (
    <LegalShell
      title="Refund and cancellation policy"
      updated={TERMS_UPDATED}
      intro={
        <p>
          This policy is part of the <Link href="/terms" className={legalLink}>Terms of Use</Link>. It covers paid plans
          and AI credits.
        </p>
      }
    >
      <Section title="Cancelling">
        <ul className={legalList}>
          <li>You can cancel at any time. There is nothing to switch off: we never charge you automatically.</li>
          <li>To cancel, simply don&apos;t pay for the next month. You keep your plan until the month you paid for ends.</li>
          <li>After that your account moves to the Free plan. Your listings, leads and messages are kept. Features that Free doesn&apos;t include stop until you pay for a plan again.</li>
        </ul>
      </Section>

      <Section title="Refunds">
        <ul className={legalList}>
          <li>Once we confirm a payment and your plan or credits are active, the payment is not refunded.</li>
          <li>There are no refunds for part of a month, or for a month you didn&apos;t use.</li>
          <li>AI credits are not refunded. Credits you bought are kept for 12 months.</li>
        </ul>
      </Section>

      <Section title="When we do refund">
        <ul className={legalList}>
          <li>You paid twice for the same month by mistake.</li>
          <li>You paid, and we could not give you the plan or credits you paid for.</li>
          <li>The law requires a refund.</li>
        </ul>
        <p>Refunds go back to the GCash number the payment came from.</p>
      </Section>

      <Section title="How to ask">
        <p>
          Send us your GCash reference number and the email on your account. <ContactLine email={contact} /> We check it
          against our payment records and reply.
        </p>
      </Section>
    </LegalShell>
  );
}
