import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { LEGAL_PAGES, OPERATOR } from "@/lib/legal";

/** The frame every legal page shares: logo, title, date, and links to the other pages. */
export function LegalShell({ title, updated, intro, children }: { title: string; updated: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-svh bg-surface">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 py-6">
        <Link href="/" aria-label="MyHomeSeller home">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto max-w-3xl px-6 pb-16">
        <h1 className="font-display text-[2.6rem] leading-tight font-medium">{title}</h1>
        <p className="mt-2 text-sm text-muted">
          Last updated {updated}. MyHomeSeller is operated by {OPERATOR}, in the Philippines.
        </p>
        {intro ? <div className="mt-6 text-[15px] leading-relaxed text-ink/90">{intro}</div> : null}
        <div className="mt-10 space-y-10 text-[15px] leading-relaxed text-ink/90">{children}</div>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto max-w-3xl px-6 py-8">
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-display text-2xl font-medium text-ink">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

export const legalList = "list-disc space-y-1.5 pl-5";
export const legalLink = "font-medium text-brand-700 underline underline-offset-2";

/** Links to the legal pages. `tone="dark"` for the blue footers. */
export function LegalLinks({ tone = "light", className = "" }: { tone?: "light" | "dark"; className?: string }) {
  return (
    <nav aria-label="Legal" className={`flex flex-wrap gap-x-5 gap-y-2 text-sm ${className}`}>
      {LEGAL_PAGES.map((p) => (
        <Link key={p.href} href={p.href} className={tone === "dark" ? "text-white/75 hover:text-white" : "text-muted hover:text-ink"}>
          {p.label}
        </Link>
      ))}
    </nav>
  );
}

/** "Email us at …", or where to write when no address is set up yet. */
export function ContactLine({ email, lead = "Email" }: { email: string | null; lead?: string }) {
  return email ? (
    <>
      {lead}{" "}
      <a href={`mailto:${email}`} className={legalLink}>
        {email}
      </a>
      .
    </>
  ) : (
    <>Use Report a problem in the app (under your name, then Help and support).</>
  );
}
