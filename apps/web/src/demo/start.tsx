import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Icon3d, type Icon3dName } from "@/components/icon-3d";
import { Logo } from "@/components/logo";
import { createClient } from "@/lib/supabase/server";
import { demoBusinessId } from "./client";

const AREAS: Array<{ href: string; icon: Icon3dName; tile: string; title: string; text: string }> = [
  { href: "/app", icon: "house", tile: "bg-tile-sky", title: "Seller app", text: "The dashboard a seller opens every day: listings, leads, Messenger chats and what the AI did." },
  { href: "/app/marketing", icon: "megaphone", tile: "bg-tile-peach", title: "Marketing Agent", text: "Video ads, Facebook posts, boosts with a spending limit, and how each post did." },
  { href: "/l", icon: "houses", tile: "bg-tile-mint", title: "Public listing page", text: "What a buyer sees from a shared link: photos, price, the inquiry form and the payment estimate." },
  { href: "/admin", icon: "chart", tile: "bg-tile-lavender", title: "Admin dashboard", text: "For the people who run MyHomeSeller: sign-ups, payments to check and sellers to verify." },
];

/** The demo's front door: `/` in the no-login demo build. */
export async function DemoStart() {
  const supabase = await createClient();
  const { data: listing } = await supabase.from("properties").select("id").eq("business_id", demoBusinessId()).eq("is_public", true).eq("status", "available").order("created_at", { ascending: true }).limit(1).maybeSingle();

  return (
    <main className="flex min-h-dvh flex-col bg-[var(--pp-ground)]">
      <header className="bg-gradient-to-r from-[#0a1f4d] via-[#0f3a8f] to-[#1565e6]">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
          <Logo className="text-white" tone="dark" />
          <a href="https://myhomeseller.ai" className="rounded-full px-3 py-1.5 text-sm font-semibold text-white/85 hover:bg-white/10 hover:text-white">
            myhomeseller.ai
          </a>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl flex-1 px-6 pt-12 pb-20 sm:pt-16">
        <p className="inline-flex rounded-full bg-tile-sky px-3 py-1 text-xs font-bold tracking-wide text-[#0c2563] uppercase">Demo, no sign-in</p>
        <h1 className="mt-4 max-w-2xl text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">Try MyHomeSeller with a sample business</h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">
          You are looking at Sample Realty, a made-up agency in Iloilo with made-up buyers and numbers. Open any screen and click around. Nothing here is saved, sent or charged.
        </p>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2">
          {AREAS.map((a) => (
            <li key={a.href}>
              <Link
                href={a.href === "/l" ? (listing ? `/l/${listing.id}` : "/properties") : a.href}
                className="group flex h-full items-start gap-4 rounded-[1.5rem] border border-line bg-white p-5 shadow-[var(--shadow-card)] transition-transform duration-200 hover:-translate-y-0.5"
              >
                <span className={`grid size-14 shrink-0 place-items-center rounded-2xl ${a.tile}`}>
                  <Icon3d name={a.icon} size={34} />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-lg font-extrabold tracking-tight text-ink">
                    {a.title}
                    <ArrowRight className="size-4 text-[#1565e6] transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                  <span className="mt-1 block text-sm text-muted">{a.text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-8 text-sm text-muted">
          Also here:{" "}
          <Link href="/properties" className="font-semibold text-[#1565e6] underline underline-offset-2">
            all public listings
          </Link>
          ,{" "}
          <Link href="/plans" className="font-semibold text-[#1565e6] underline underline-offset-2">
            the plans
          </Link>{" "}
          and{" "}
          <Link href="/get-app" className="font-semibold text-[#1565e6] underline underline-offset-2">
            how to install the app
          </Link>
          . Buttons that would save, send a message or spend money only show a note.
        </p>
      </div>
    </main>
  );
}
