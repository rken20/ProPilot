import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalSection as Section, LegalShell, legalLink, legalList } from "@/components/legal";
import { TERMS_UPDATED, contactEmail } from "@/lib/legal";

export const metadata: Metadata = { title: "Listing rules · MyHomeSeller", alternates: { canonical: "/rules" } };

/** What may be listed and how sellers may contact buyers. Part of the Terms of Use. */
export default function RulesPage() {
  const contact = contactEmail();
  return (
    <LegalShell
      title="Listing rules"
      updated={TERMS_UPDATED}
      intro={
        <p>
          These rules keep listings on MyHomeSeller honest and buyers safe. They are part of the{" "}
          <Link href="/terms" className={legalLink}>Terms of Use</Link>.
        </p>
      }
    >
      <Section title="What you may list">
        <ul className={legalList}>
          <li>Real properties in the Philippines that exist and are for sale now.</li>
          <li>Only properties you own, or that the owner or developer has authorised you to offer.</li>
          <li>One listing for each property or unit. Don&apos;t post the same one twice to fill the page.</li>
        </ul>
      </Section>

      <Section title="Honest details">
        <ul className={legalList}>
          <li>The price is the real asking price. Don&apos;t post a low price to draw inquiries and then quote a higher one.</li>
          <li>The location, size, rooms and financing terms are true to the best of your knowledge.</li>
          <li>Photos and videos show the actual property. Don&apos;t use another property&apos;s photos, and don&apos;t edit photos to add or hide things that change what a buyer is getting.</li>
          <li>Say truthfully whether you are the owner, a licensed broker or an agent, and give your licence number where the form asks for it.</li>
          <li>Mark a property as reserved or sold when it is, so buyers aren&apos;t invited to something that is gone.</li>
        </ul>
      </Section>

      <Section title="How you treat buyers">
        <ul className={legalList}>
          <li>Use a buyer&apos;s details only to answer and follow up on what they asked about.</li>
          <li>Stop messaging a buyer who asks you to stop.</li>
          <li>No pressure tactics, false urgency or made-up offers from other buyers.</li>
          <li>No wording that turns people away because of religion, ethnicity, sex, disability, age or family status.</li>
          <li>Never ask a buyer to pay a reservation or any fee to MyHomeSeller. We don&apos;t collect money for sales.</li>
        </ul>
      </Section>

      <Section title="Your Facebook Page and ads">
        <ul className={legalList}>
          <li>Posts, automatic replies and boosts made through MyHomeSeller must follow Meta&apos;s own rules for Pages, Messenger and housing ads.</li>
          <li>You decide which automatic replies are on, and you approve what is posted and what is boosted.</li>
        </ul>
      </Section>

      <Section title="What happens when a rule is broken">
        <ul className={legalList}>
          <li>Anyone can report a listing from its public page. We review reports, and our own checks flag listings that look wrong.</li>
          <li>We may take a listing down, remove a &quot;Verified seller&quot; mark, or restrict or close an account. For serious cases, such as fraud, we may also report it to the authorities.</li>
          <li>
            If you think we took something down by mistake, tell us. <ContactLine email={contact} />
          </li>
        </ul>
      </Section>
    </LegalShell>
  );
}
