import { sayIn } from "@/lib/lang";
import { LangProvider } from "@/components/lang";
import { siteLang } from "@/lib/lang-server";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { ChevronDown, EllipsisVertical, MonitorDown, Share } from "lucide-react";
import type { ReactNode } from "react";
import { Icon3d, type Icon3dName } from "@/components/icon-3d";
import { InstallHere } from "@/components/install-app";
import { Logo } from "@/components/logo";
import { SiteLangToggle } from "@/components/site-lang-toggle";
import { buttonClass, cx } from "@/components/ui";
import { getOrigin, getUser } from "@/lib/auth";
import { deviceKey, installDevice } from "@/lib/install-rules";
import { qrPath } from "@/lib/qr";

export const metadata: Metadata = {
  title: "Get the app · MyHomeSeller",
  description: "Install MyHomeSeller on your phone or computer in one tap. No app store needed.",
  alternates: { canonical: "/get-app" },
};

const icon = "inline size-4 align-[-3px]";

/** How to install MyHomeSeller on a phone or computer. Public, so it can be shared and scanned. */
export default async function GetAppPage() {
  const lang = await siteLang();
  const say = sayIn(lang);
  const url = `${await getOrigin()}/get-app`;
  const qr = qrPath(url);
  // The server's read of the device, so the right way to install is there from the first paint.
  // Someone without an account goes on to choose a plan and sign up; someone signed in just installs.
  const signedIn = await getUser()
    .then(Boolean)
    .catch(() => false);
  const device = deviceKey(installDevice((await headers()).get("user-agent") ?? ""));
  return (
    <div className="min-h-svh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" aria-label="MyHomeSeller home">
          <Logo />
        </Link>
        <Link href="/app" className={buttonClass("ghost", "min-h-11")}>
          Open MyHomeSeller
        </Link>
      </header>

      <LangProvider lang={lang}>
      <main className="mx-auto max-w-5xl px-5 pb-20 sm:px-8">
        <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-frame-1 via-frame-2 to-frame-3 p-6 text-white shadow-[var(--shadow-lift)] sm:p-10">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-xl">
              <h1 className="text-[2rem] leading-[1.1] font-extrabold tracking-tight text-balance sm:text-[2.6rem]">Get the MyHomeSeller app</h1>
              <p className="mt-3 text-[15px] text-white/80">
                {say("It gets its own icon, opens full screen and updates by itself. No app store needed.", "May sarili itong icon, full screen kapag binuksan, at kusang nag-a-update. Hindi kailangan ng app store.")}
              </p>
              <div className="mt-6">
                <InstallHere initial={device} url={url} next={signedIn ? undefined : "/plans"} />
              </div>
            </div>
            {/* A phone showing the real dashboard (with a sample business). It runs off the bottom of the panel, which crops it. */}
            <div className="h-[19rem] shrink-0 self-start max-lg:hidden lg:mr-8">
              <div className="w-[230px] rotate-[4deg] rounded-[2.5rem] bg-[#0b1220] p-2 shadow-[0_34px_60px_-18px_rgb(0_0_0/0.65)] ring-1 ring-white/25">
                <div className="overflow-hidden rounded-[2rem] bg-[#0c2563]">
                  {/* The status bar, in the app bar's navy, with the camera. */}
                  <div className="grid h-6 place-items-center">
                    <span className="h-2.5 w-14 rounded-full bg-[#0b1220]" />
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static screenshot */}
                  <img src="/images/get-app/dashboard-phone.webp" alt={say("The MyHomeSeller dashboard on a phone", "Ang MyHomeSeller dashboard sa phone")} width={520} height={1125} className="block w-full" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Reading this on a computer: the quickest way to get this page onto the phone. */}
        <section className="mt-5 flex items-center gap-6 rounded-[1.5rem] border border-line bg-white p-6 shadow-[var(--shadow-card)] max-md:hidden">
          <svg viewBox={`0 0 ${qr.size} ${qr.size}`} className="size-36 shrink-0 rounded-xl bg-[#fff]" role="img" aria-label="QR code that opens this page">
            <path d={qr.path} fill="#0f1b3d" />
          </svg>
          <div className="min-w-0">
            <h2 className="text-lg font-bold">{say("Want it on your phone? Scan this", "Gusto mo sa phone mo? I-scan ito")}</h2>
            <p className="mt-1 text-sm text-muted">{say("Point your phone's camera at the code and tap the link. The page shows the install button for your phone.", "Itutok ang camera ng phone mo sa code at i-tap ang link. Ipapakita ng page ang install button para sa phone mo.")}</p>
            <p className="mt-3 truncate font-mono text-sm text-ink">{url}</p>
          </div>
        </section>

        <details className="group mt-5 rounded-[1.5rem] border border-line bg-white shadow-[var(--shadow-card)]">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-6 py-4 font-bold text-ink [&::-webkit-details-marker]:hidden">
            {say("Installing on another device? See the steps", "Sa ibang device mag-i-install? Tingnan ang steps")}
            <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
          </summary>
        <div className="grid gap-5 px-6 pb-6 md:grid-cols-3">
          <Device icon="phone" tile="bg-tile-mint" name="Android">
            <li>{say("Open this page in Chrome.", "Buksan ang page na ito sa Chrome.")}</li>
            <li>
              {say("Tap the menu", "I-tap ang menu")} <EllipsisVertical className={`${icon} -mx-1`} aria-hidden />
              {say(", then", ", tapos")} <b>Install app</b> {say("or", "o")} <b>Add to Home screen</b>.
            </li>
            <li>
              {say("Tap", "I-tap ang")} <b>Install</b>. {say("MyHomeSeller appears with your other apps.", "Lalabas ang MyHomeSeller kasama ng ibang apps mo.")}
            </li>
          </Device>
          <Device icon="phone" tile="bg-tile-sky" name="iPhone and iPad">
            <li>{say("Open this page in Safari.", "Buksan ang page na ito sa Safari.")}</li>
            <li>
              {say("Tap Share", "I-tap ang Share")} <Share className={icon} aria-hidden />{" "}
              {say("(on newer iPhones, tap ··· at the bottom right first), then", "(sa mas bagong iPhone, i-tap muna ang ··· sa kanang ibaba), tapos")} <b>Add to Home Screen</b>.
            </li>
            <li>
              {say("Tap", "I-tap ang")} <b>Add</b>. {say("MyHomeSeller appears on your home screen.", "Lalabas ang MyHomeSeller sa home screen mo.")}
            </li>
          </Device>
          <Device icon="laptop" tile="bg-tile-peach" name="Computer">
            <li>{say("Open this page in Chrome or Edge.", "Buksan ang page na ito sa Chrome o Edge.")}</li>
            <li>
              {say("Click the install icon", "I-click ang install icon")} <MonitorDown className={icon} aria-hidden />{" "}
              {say("at the end of the address bar.", "sa dulo ng address bar.")}
            </li>
            <li>
              {say("Click", "I-click ang")} <b>Install</b>. {say("MyHomeSeller opens in its own window.", "Magbubukas ang MyHomeSeller sa sarili nitong window.")}
            </li>
          </Device>
        </div>

        </details>

        <div className="mt-8 flex justify-center">
          <SiteLangToggle lang={lang} />
        </div>
      </main>
      </LangProvider>
    </div>
  );
}

function Device({ icon, tile, name, children }: { icon: Icon3dName; tile: string; name: string; children: ReactNode }) {
  return (
    <section className={cx("rounded-[1.5rem] p-6", tile)}>
      <Icon3d name={icon} size={44} />
      <h2 className="mt-3 text-lg font-bold">{name}</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-ink/85 marker:font-bold">{children}</ol>
    </section>
  );
}
