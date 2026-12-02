"use client";

import { useSay } from "@/components/lang";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowRight, Check, Copy, Ellipsis, EllipsisVertical, MonitorDown, Share, X } from "lucide-react";
import { Icon3d } from "@/components/icon-3d";
import { buttonClass, cx } from "@/components/ui";
import { chromeIntent, deviceFromKey, deviceKey, installDevice } from "@/lib/install-rules";

/** Chrome's "this site can be installed" event. The root layout keeps it on window until it's needed. */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type InstallWindow = Window & { __ppInstall?: InstallEvent | null };

const DISMISSED = "pp-install-hidden";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** "installed" when opened from the home-screen icon; otherwise which steps to show. */
function platform(): "installed" | "ios" | "other" {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  const ua = navigator.userAgent;
  // iPads report themselves as Macs; a Mac has no touch screen.
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1) ? "ios" : "other";
}

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISSED) === "1";
  } catch {
    return false;
  }
}

function useInstall() {
  const where = useSyncExternalStore(subscribe, platform, () => null);
  const [event, setEvent] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const read = () => setEvent((window as InstallWindow).__ppInstall ?? null);
    read();
    window.addEventListener("pp-install", read);
    return () => window.removeEventListener("pp-install", read);
  }, []);

  /** Opens the browser's own install prompt. "unavailable" when the browser hasn't offered one (yet). */
  async function install(): Promise<"accepted" | "dismissed" | "unavailable"> {
    if (!event) return "unavailable";
    let outcome: "accepted" | "dismissed" = "dismissed";
    try {
      await event.prompt();
      outcome = (await event.userChoice).outcome;
    } catch {
      // The browser already showed its own prompt; the written steps still work.
    }
    (window as InstallWindow).__ppInstall = null;
    setEvent(null);
    return outcome;
  }
  return { where, canPrompt: event !== null, install };
}

function IosSteps() {
  const say = useSay();
  return (
    <>
      {say("In Safari, tap", "Sa Safari, i-tap ang")} <Share className="mx-0.5 inline size-4 align-[-3px]" aria-label="Share" />{" "}
      {say("(on newer iPhones, tap ··· first), then", "(sa mas bagong iPhone, i-tap muna ang ···), tapos")}{" "}
      <span className="font-semibold text-ink">Add to Home Screen</span>.
    </>
  );
}

function AndroidSteps() {
  const say = useSay();
  return (
    <>
      {say("In Chrome, tap", "Sa Chrome, i-tap ang")} <EllipsisVertical className="-mx-1 inline size-4 align-[-3px]" aria-label={say("the menu", "menu")} />
      {say(", then", ", tapos")}{" "}
      <span className="font-semibold text-ink">Install app</span> {say("or", "o")} <span className="font-semibold text-ink">Add to Home screen</span>.
    </>
  );
}

/** A dismissible nudge on the dashboard until the app is installed. */
export function InstallBanner() {
  const { where, canPrompt, install } = useInstall();
  const dismissed = useSyncExternalStore(
    () => () => {},
    wasDismissed,
    () => true,
  );
  const [hidden, setHidden] = useState(false);
  const say = useSay();
  if (!where || where === "installed" || dismissed || hidden) return null;

  function hide() {
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {
      // Private windows may block storage; it stays hidden for this visit.
    }
    setHidden(true);
  }

  return (
    <section aria-label="Get the app" className="relative flex items-start gap-3 rounded-[1.5rem] bg-tile-lavender p-4 pr-11 lg:items-center lg:pl-5 lg:pr-14">
      <Icon3d name="phone" size={40} className="shrink-0" />
      <div className="min-w-0 lg:flex lg:flex-1 lg:items-center lg:justify-between lg:gap-4">
        <div>
          <p className="font-bold">Get the MyHomeSeller app</p>
          <p className="mt-0.5 text-sm text-muted">
            {canPrompt ? (
              say("One tap to open, full screen. No app store needed.", "Isang tap lang para buksan, full screen. Hindi kailangan ng app store.")
            ) : (
              <>
                <span className="lg:hidden">{where === "ios" ? <IosSteps /> : <AndroidSteps />}</span>
                <span className="max-lg:hidden">{say("Install it on your phone or computer. No app store needed.", "I-install sa phone o computer mo. Hindi kailangan ng app store.")}</span>
              </>
            )}
          </p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 lg:mt-0 lg:shrink-0">
          {canPrompt ? (
            <button type="button" onClick={install} className={buttonClass("primary")}>
              Install app
            </button>
          ) : null}
          <Link href="/get-app" className={buttonClass("secondary")}>
            {canPrompt ? "Other devices" : "How to install"}
          </Link>
        </div>
      </div>
      <button type="button" onClick={hide} aria-label="Hide" className="absolute right-2 top-2 grid size-9 place-items-center rounded-full text-muted hover:bg-white/60 hover:text-ink">
        <X className="size-4" aria-hidden />
      </button>
    </section>
  );
}

const noSubscribe = () => () => {};

/** One step of written help on the grape panel, with its number. */
function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-sm font-extrabold text-[#0c2563]">{n}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}
const stepIcon = "mx-0.5 inline size-[1.1em] align-[-3px]";

function CopyLink({ url }: { url: string }) {
  const say = useSay();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // No clipboard here: the address is on the page to copy by hand.
    }
  }
  return (
    <button type="button" onClick={copy} className={buttonClass("inverse", "min-h-11")}>
      {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {copied ? say("Link copied", "Na-copy na ang link") : say("Copy link", "I-copy ang link")}
    </button>
  );
}

/**
 * The install panel on the Get the app page (on the grape panel). It shows only
 * what works on this device: one button where the browser can install from a
 * button, the two taps an iPhone needs, or a way out of an app's built-in
 * browser. `initial` is the server's read of the device, so the right thing is
 * on screen from the first paint.
 */
export function InstallHere({ initial, url, next }: { initial: string; url: string; /** Where a visitor without an account goes after the install step: choosing a plan. Left out for someone signed in. */ next?: string }) {
  const say = useSay();
  const router = useRouter();
  const { where, canPrompt, install } = useInstall();
  const key = useSyncExternalStore(
    noSubscribe,
    () => deviceKey(installDevice(navigator.userAgent, navigator.maxTouchPoints)),
    () => initial,
  );
  const device = deviceFromKey(key);
  const [state, setState] = useState<"idle" | "nudge" | "installing">("idle");
  useEffect(() => {
    const done = () => setState("installing");
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);

  const box = "rounded-2xl bg-white/12 p-4 text-[15px] leading-relaxed ring-1 ring-white/15";
  const strong = "font-bold text-white";
  // Where the browser can't install from a button, the next step is a button of its own.
  const onward = next ? (
    <Link href={next} className={buttonClass("inverse", "min-h-12 px-6 text-[15px]")}>
      {say("Next: Choose Your Plan", "Sunod: Pumili ng Plan")} <ArrowRight className="size-4" aria-hidden />
    </Link>
  ) : null;

  if (where === "installed") {
    return <p className="rounded-full bg-white/15 px-4 py-2.5 text-sm font-semibold">{say("You're using the installed app. It updates by itself.", "Installed app na ang gamit mo. Kusa itong nag-a-update.")}</p>;
  }

  if (state === "installing") {
    return (
      <div className={box} role="status">
        <p className={strong}>{say("Installing MyHomeSeller…", "Ini-install ang MyHomeSeller…")}</p>
        <p className="mt-1 text-white/80">
          {say("In a moment you'll find it with your other apps. Open it from there next time.", "Maya-maya, makikita mo na ito kasama ng ibang apps mo. Doon mo na ito buksan sa susunod.")}
        </p>
      </div>
    );
  }

  if (device.way === "prompt") {
    const phone = /Android/.test(typeof navigator === "undefined" ? "" : navigator.userAgent);
    async function tap() {
      const outcome = await install();
      // No prompt from the browser yet (it offers one after a short while on the site): show the one manual step.
      if (outcome === "unavailable") return setState("nudge");
      // The browser's install box has closed. A visitor without an account goes on to choose a plan.
      if (next) return router.push(outcome === "accepted" ? `${next}?installed=1` : next);
      if (outcome === "accepted") setState("installing");
    }
    return (
      <div className="space-y-3">
        <button type="button" onClick={tap} className={buttonClass("inverse", "min-h-12 px-7 text-[15px]")}>
          <MonitorDown className="size-5" aria-hidden />
          {say("Install MyHomeSeller", "I-install ang MyHomeSeller")}
        </button>
        {state === "nudge" && !canPrompt ? (
          <p className={box} role="status">
            {phone ? (
              <>
                {say("One more tap: open the browser menu", "Isa pang tap: buksan ang menu ng browser")} <EllipsisVertical className={`${stepIcon} -mx-0.5`} aria-hidden />{" "}
                {say("at the top right, then choose", "sa kanang itaas, tapos piliin ang")} <b className={strong}>Install app</b> {say("or", "o")}{" "}
                <b className={strong}>Add to Home screen</b>.
              </>
            ) : (
              <>
                {say("One more click: press the install icon", "Isa pang click: pindutin ang install icon")} <MonitorDown className={stepIcon} aria-hidden />{" "}
                {say("at the end of the address bar, then", "sa dulo ng address bar, tapos")} <b className={strong}>Install</b>.
              </>
            )}
          </p>
        ) : (
          <p className="text-sm text-white/75">
            {next
              ? say("One tap, about 10 seconds. Then you choose your plan.", "Isang tap, mga 10 segundo. Tapos pipili ka ng plan.")
              : say("One tap, about 10 seconds. No app store needed.", "Isang tap, mga 10 segundo. Hindi kailangan ng app store.")}
          </p>
        )}
        {state === "nudge" ? onward : null}
      </div>
    );
  }

  if (device.way === "ios") {
    const add = (
      <>
        {say("then", "tapos")} <b className={strong}>Add to Home Screen</b>.
      </>
    );
    // The word, its icon and any comma stay on one line together.
    const share = (after = "") => (
      <span className="whitespace-nowrap">
        <b className={strong}>Share</b> <Share className={cx(stepIcon, after && "mr-0")} aria-hidden />
        {after}
      </span>
    );
    return (
      <>
        <p className={cx(box, "text-base")}>
          {device.ios === "safari26" ? (
            <>
              {say("Tap", "I-tap ang")} <Ellipsis className={cx(stepIcon, "rounded-full bg-white/20")} aria-label={say("the three dots", "tatlong tuldok")} />{" "}
              {say("below, then", "sa ibaba, tapos")} {share(",")} {add}
            </>
          ) : device.ios === "safari" ? (
            <>
              {say("Tap", "I-tap ang")} {share()} {say("below,", "sa ibaba,")} {add}
            </>
          ) : device.ios === "ipad" ? (
            <>
              {say("Tap", "I-tap ang")} {share()} {say("at the top,", "sa itaas,")} {add}
            </>
          ) : (
            <>
              {say("Tap", "I-tap ang")} {share()} {say("beside the address bar,", "sa tabi ng address bar,")} {add}
            </>
          )}
        </p>
        {onward ? <div className="mt-3">{onward}</div> : null}
        {/* On an iPhone in Safari, an arrow bobs just above the browser's bar, over the button to tap:
            the ··· at the right on Safari 26 and later, Share in the middle before that. */}
        {device.ios === "safari26" || device.ios === "safari" ? (
          <span
            aria-hidden
            className={cx(
              "pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] z-50 grid size-12 place-items-center rounded-full bg-sun text-sun-ink shadow-[0_10px_24px_-8px_rgb(0_0_0/0.5)] ring-4 ring-white/70 motion-safe:animate-bounce",
              device.ios === "safari26" ? "right-3" : "left-1/2 -ml-6",
            )}
          >
            <ArrowDown className="size-6" strokeWidth={3} />
          </span>
        ) : null}
      </>
    );
  }

  if (device.way === "in-app-android") {
    const intent = chromeIntent(url);
    return (
      <div className="space-y-3">
        <p className={box}>
          {say(
            `You're inside ${device.inApp}'s own browser, which can't install apps. Open this page in Chrome, then tap Install there.`,
            `Nasa sariling browser ka ng ${device.inApp}, na hindi nakakapag-install ng apps. Buksan ang page na ito sa Chrome, tapos i-tap ang Install doon.`,
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {intent ? (
            <a href={intent} className={buttonClass("inverse", "min-h-12 px-7 text-[15px]")}>
              {say("Open in Chrome", "Buksan sa Chrome")}
            </a>
          ) : null}
          <CopyLink url={url} />
        </div>
        {onward}
      </div>
    );
  }

  if (device.way === "in-app-ios") {
    return (
      <div className="space-y-3">
        <div className={box}>
          <p className={strong}>
            {say(`You're inside ${device.inApp}'s own browser, which can't install apps.`, `Nasa sariling browser ka ng ${device.inApp}, na hindi nakakapag-install ng apps.`)}
          </p>
          <ol className="mt-3 space-y-2.5">
            <Step n={1}>
              {say("Tap the", "I-tap ang")} <b className={strong}>···</b> {say("or Share button, then", "o Share button, tapos")}{" "}
              <b className={strong}>Open in Safari</b> ({say("or", "o")} <b className={strong}>Open in external browser</b>).
            </Step>
            <Step n={2}>{say("In Safari, follow the two taps shown there.", "Sa Safari, sundan ang dalawang tap na ipapakita doon.")}</Step>
          </ol>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyLink url={url} />
          {onward}
        </div>
      </div>
    );
  }

  if (device.way === "mac-safari") {
    return (
      <div className="space-y-3">
      <p className={box}>
        {say("In Safari, click", "Sa Safari, i-click ang")} <b className={strong}>Share</b> <Share className={stepIcon} aria-hidden />{" "}
        {say("in the toolbar, then", "sa toolbar, tapos")} <b className={strong}>Add to Dock</b>.{" "}
        {say("MyHomeSeller then opens in its own window.", "Magbubukas na ang MyHomeSeller sa sarili nitong window.")}
      </p>
      {onward}
      </div>
    );
  }

  if (device.way === "firefox-android") {
    return (
      <div className="space-y-3">
      <p className={box}>
        {say("In Firefox, tap the menu", "Sa Firefox, i-tap ang menu")} <EllipsisVertical className={`${stepIcon} -mx-0.5`} aria-hidden />
        {say(", then", ", tapos")} <b className={strong}>Install</b> {say("or", "o")} <b className={strong}>Add app to Home screen</b>.
      </p>
      {onward}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className={box}>
        {say(
          "This browser can't install apps. Open this page in Chrome or Edge, or scan the code below to install on your phone.",
          "Hindi nakakapag-install ng apps ang browser na ito. Buksan ang page na ito sa Chrome o Edge, o i-scan ang code sa ibaba para ma-install sa phone mo.",
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <CopyLink url={url} />
        {onward}
      </div>
    </div>
  );
}

/** The same help, always available on the Account page. */
export function InstallCard({ className }: { className?: string }) {
  const say = useSay();
  const { where, canPrompt, install } = useInstall();
  return (
    <div className={cx("rounded-[1.5rem] border border-line bg-white p-6 shadow-[var(--shadow-card)]", className)}>
      <div className="flex items-start gap-3">
        <Icon3d name="phone" size={40} className="shrink-0" />
        <div className="min-w-0">
          <p className="font-medium">MyHomeSeller on your phone</p>
          {where === "installed" ? (
            <p className="mt-1 text-sm text-muted">{say("You're using the installed app. It updates by itself.", "Installed app na ang gamit mo. Kusa itong nag-a-update.")}</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">{say("Add it to your home screen: its own icon, full screen, no app store needed.", "I-add ito sa home screen mo: may sariling icon, full screen, hindi kailangan ng app store.")}</p>
              {canPrompt ? (
                <button type="button" onClick={install} className={buttonClass("primary", "mt-3")}>
                  Install app
                </button>
              ) : null}
              <ul className="mt-3 space-y-1.5 text-sm text-muted">
                {where !== "ios" ? (
                  <li>
                    <span className="font-semibold text-ink">Android:</span> <AndroidSteps />
                  </li>
                ) : null}
                {where !== "other" || !canPrompt ? (
                  <li>
                    <span className="font-semibold text-ink">iPhone:</span> <IosSteps />
                  </li>
                ) : null}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
