import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalSection as Section, LegalShell, legalLink, legalList } from "@/components/legal";
import { OPERATOR, TERMS_UPDATED, contactEmail } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of Use · MyHomeSeller", alternates: { canonical: "/terms" } };

/** The agreement between MyHomeSeller and the people who use it. */
export default function TermsPage() {
  const contact = contactEmail();
  return (
    <LegalShell
      title="Terms of Use"
      updated={TERMS_UPDATED}
      intro={
        <p>
          These terms are the agreement between you and {OPERATOR} (&quot;MyHomeSeller&quot;, &quot;we&quot;) for using
          myhomeseller.ai and the MyHomeSeller app. By creating an account, or by using the app after we ask you to agree,
          you accept them. If you don&apos;t agree, please don&apos;t use MyHomeSeller.
        </p>
      }
    >
      <Section title="1. Who can use MyHomeSeller">
        <ul className={legalList}>
          <li>You must be at least 18 and able to enter into a contract.</li>
          <li>Give your real name and a working email, and keep your password to yourself. You are responsible for what is done from your account.</li>
          <li>If you add people to your team, you are responsible for what they do in your business&apos;s account.</li>
        </ul>
      </Section>

      <Section title="2. What MyHomeSeller is, and what it isn't">
        <p>
          MyHomeSeller is software that helps property owners, agents and brokers list properties, answer buyers and
          follow up. It is a tool.
        </p>
        <ul className={legalList}>
          <li>We are not a real estate broker, salesperson, appraiser or lender, and we are not a party to any sale, lease or reservation.</li>
          <li>Buyers and sellers deal with each other directly. We don&apos;t hold money for a sale and we don&apos;t guarantee that a sale will happen.</li>
          <li>
            We don&apos;t inspect properties or check every listing. A &quot;Verified seller&quot; mark means we reviewed
            the documents that seller sent us on that date. It is not a guarantee about the seller or the property.
          </li>
        </ul>
      </Section>

      <Section title="3. Your listings and content">
        <ul className={legalList}>
          <li>You are responsible for everything you post: the property details, price, photos, and your replies to buyers.</li>
          <li>
            You must follow the <Link href="/rules" className={legalLink}>Listing rules</Link>. In short: real properties
            you have the right to offer, honest prices and details, and photos of the actual property.
          </li>
          <li>
            Your content stays yours. You give us permission to store it, show it on your public listing pages, send it
            to the channels you connect (such as your Facebook Page) and include it in emails to buyers who asked for
            matching listings.
          </li>
          <li>
            If you are a real estate broker or salesperson, you are responsible for holding the licence and registration
            the law requires (Republic Act 9646) and for saying truthfully whether you are the owner, a broker or an agent.
          </li>
        </ul>
      </Section>

      <Section title="4. AI features">
        <p>MyHomeSeller uses AI to answer buyers, write listing text, score leads, suggest follow-ups and compare prices.</p>
        <ul className={legalList}>
          <li>AI can be wrong. Check what it writes before you rely on it.</li>
          <li>Messages sent from your Page or account are yours, including automatic replies you switched on. You can switch them off at any time.</li>
          <li>Price comparisons are estimates from asking prices found online. They are not appraisals and not sold prices. You decide your price.</li>
          <li>Lead scores are a guide to who to call first. They are not a judgement about any person.</li>
        </ul>
      </Section>

      <Section title="5. Facebook, Google and other connected services">
        <ul className={legalList}>
          <li>When you connect a Facebook Page or a Google account, you allow MyHomeSeller to act on it only in the ways the connection screen describes.</li>
          <li>You must follow those services&apos; own rules. If they change, limit or stop a feature, the matching part of MyHomeSeller may stop working.</li>
          <li>When you boost a post, the ad money goes from your own ad account to Meta. We never handle it.</li>
        </ul>
      </Section>

      <Section title="6. Plans and payment">
        <ul className={legalList}>
          <li>Plans and prices are shown on the Plans page and in Billing, in Philippine pesos. The Free plan costs nothing.</li>
          <li>Paid plans are paid by GCash, one month at a time. A plan starts when we confirm your payment.</li>
          <li>We never charge you automatically. If you don&apos;t pay for the next month, your account moves to Free when the paid month ends. Your listings and leads are kept.</li>
          <li>Each plan has monthly limits, shown in Billing. AI credits you buy are used after a month&apos;s limit is reached and are kept for 12 months.</li>
          <li>We may change prices or what a plan includes. A change applies from your next payment, never to a month you already paid for.</li>
          <li>
            Refunds are covered by the <Link href="/refunds" className={legalLink}>Refund and cancellation policy</Link>.
          </li>
        </ul>
      </Section>

      <Section title="7. What you must not do">
        <ul className={legalList}>
          <li>Break the law, or help someone else to.</li>
          <li>Post false, misleading or fraudulent listings, or pretend to be someone you aren&apos;t.</li>
          <li>Send spam, or contact buyers who didn&apos;t ask to hear from you.</li>
          <li>Collect other people&apos;s data from MyHomeSeller with scrapers or bots.</li>
          <li>Try to get into accounts or data that aren&apos;t yours, get around plan limits, or disrupt the service.</li>
          <li>Resell or share your access as a service to others without our written agreement.</li>
        </ul>
      </Section>

      <Section title="8. Suspension and closing your account">
        <ul className={legalList}>
          <li>We may take down a listing, or restrict or close an account, that breaks these terms or the Listing rules, that is reported and found to be misleading, or that puts other people at risk. Where we can, we tell you why.</li>
          <li>You can stop using MyHomeSeller at any time and ask us to delete your account and data, as the Privacy Policy explains.</li>
        </ul>
      </Section>

      <Section title="9. If you are a buyer or visitor">
        <ul className={legalList}>
          <li>An inquiry you send from a listing goes to the business that posted it. That business, not MyHomeSeller, answers you and is responsible for what it tells you.</li>
          <li>Check a property, its papers and the seller yourself before you pay anything. Use the Report link on a listing if something looks wrong.</li>
        </ul>
      </Section>

      <Section title="10. The service as it is">
        <p>
          MyHomeSeller is in beta. We work to keep it running and correct, but we provide it as it is, without a promise
          that it will always be available, free of errors, or fit for a particular purpose. Features may change. Keep
          your own copies of anything you can&apos;t afford to lose.
        </p>
      </Section>

      <Section title="11. Limits on our responsibility">
        <p>To the extent the law allows:</p>
        <ul className={legalList}>
          <li>We are not responsible for deals between buyers and sellers, for what users post, for what AI writes, or for outages of services we don&apos;t run (such as Facebook, Google or GCash).</li>
          <li>We are not liable for lost profits, lost sales or indirect losses.</li>
          <li>Our total liability to you is limited to what you paid us in the 12 months before the claim.</li>
        </ul>
        <p>Nothing here takes away rights you have under Philippine law that cannot be waived.</p>
      </Section>

      <Section title="12. Privacy">
        <p>
          The <Link href="/privacy" className={legalLink}>Privacy Policy</Link> explains what personal data we handle and
          why. If you collect buyers&apos; details through MyHomeSeller, you are responsible for using them lawfully
          under the Data Privacy Act of 2012 (Republic Act 10173): only to answer and follow up on their inquiry, unless
          they agreed to more.
        </p>
      </Section>

      <Section title="13. Changes to these terms">
        <p>
          If we change these terms, we&apos;ll update the date at the top. For changes that affect your rights, we&apos;ll
          tell signed-in users in the app and ask you to agree again.
        </p>
      </Section>

      <Section title="14. Law and disputes">
        <p>
          Philippine law governs these terms. Please contact us first so we can try to fix a problem. A dispute we
          can&apos;t settle goes to the proper courts of the Philippines.
        </p>
      </Section>

      <Section title="15. Contact">
        <p>
          <ContactLine email={contact} lead="Questions about these terms? Email" />
        </p>
      </Section>
    </LegalShell>
  );
}
