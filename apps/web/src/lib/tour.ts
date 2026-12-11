/**
 * The in-app tour (owner's decisions, 10 Dec 2026): a spotlight tour that
 * points at the real buttons. Everyone gets the first-time tour once; after an
 * upgrade, a short tour of only what the new plan adds. What a person has seen
 * is kept on their profile (profiles.tours_seen), so it shows once on any device.
 *
 * Pure: the dashboard works out the steps, the Tour component shows them.
 */
import type { Say } from "./lang";
import type { PlanInfo } from "./plan";

export const TOUR_TIERS = ["basic", "pro", "agency"] as const;
export type TourTier = (typeof TOUR_TIERS)[number];
export type TourKey = "welcome" | TourTier;
export const TOUR_KEYS: readonly TourKey[] = ["welcome", ...TOUR_TIERS];

export type TourStep = {
  /** The data-tour value of the element to point at. No target: a card in the middle of the screen. */
  target?: string;
  title: string;
  body: string;
  link?: { href: string; label: string };
};

/** What each plan adds, cumulatively: Agency has seen Pro's and Basic's features too. */
export function tiersFor(planCode: string): TourTier[] {
  const i = (TOUR_TIERS as readonly string[]).indexOf(planCode);
  return i < 0 ? [] : TOUR_TIERS.slice(0, i + 1);
}

/** Which tours are due. `replay` (Take the tour again) shows everything the plan has. */
export function toursDue(planCode: string, seen: readonly string[], replay = false): { welcome: boolean; tiers: TourTier[] } {
  const tiers = tiersFor(planCode);
  if (replay) return { welcome: true, tiers };
  return { welcome: !seen.includes("welcome"), tiers: tiers.filter((t) => !seen.includes(t)) };
}

export const isTourKey = (v: unknown): v is TourKey => typeof v === "string" && (TOUR_KEYS as readonly string[]).includes(v);

const n = (v: number | null) => (v === null ? "unlimited" : v.toLocaleString("en-PH"));

export type TourContext = {
  firstName: string;
  plan: Pick<PlanInfo, "name" | "aiReplies" | "homeFinderBuyers" | "videoAds" | "priceChecks" | "teamMembers">;
  /** Owners and admins: they add listings, set lowest prices and invite people. */
  canManage: boolean;
  canAddProperty: boolean;
};

/** The steps for the tours that are due. Empty when nothing is due. */
export function tourSteps(due: { welcome: boolean; tiers: readonly TourTier[] }, ctx: TourContext, say: Say): TourStep[] {
  const steps: TourStep[] = [];
  const name = ctx.firstName ? `, ${ctx.firstName}` : "";
  const p = ctx.plan;

  // Together with the welcome tour, the AI's chat replies and lead scores fold into the Messages and Leads stops.
  const ai = due.tiers.includes("basic");
  if (due.welcome) {
    steps.push(
      {
        title: say(`Welcome to MyHomeSeller${name}!`, `Welcome sa MyHomeSeller${name}!`),
        body: say(
          "A quick look around, about a minute. Press Next, or Skip if you'd rather explore on your own.",
          "Mabilis na tour, mga isang minuto lang. I-press ang Next, o Skip kung gusto mong mag-explore mag-isa.",
        ),
      },
      {
        target: "nav-properties",
        title: say("Your Properties", "Ang Properties mo"),
        body: say(
          "Your listings live here. Each one gets a public page to share on Facebook, with photos, the price and a loan estimator.",
          "Nandito ang mga listing mo. Bawat isa may sariling public page na pwedeng i-share sa Facebook, may photos, presyo at loan estimator.",
        ),
      },
      ...(ctx.canAddProperty
        ? [
            {
              target: "add-property",
              title: say("Start with your first property", "Simulan sa una mong property"),
              body: say(
                "The assistant only talks about what you add here, so this is the best first step.",
                "Ang ina-add mo lang dito ang alam ng assistant, kaya ito ang pinakamagandang unang hakbang.",
              ),
            },
          ]
        : []),
      {
        target: "nav-pipeline",
        title: "Leads",
        body: ai
          ? say(
              "Every inquiry and chat becomes a lead here, followed from Inquiry to Won. Each morning the AI scores them Hot, Warm or Cold, so you know who to call first.",
              "Bawat inquiry at chat ay nagiging lead dito, mula Inquiry hanggang Won. Tuwing umaga, binibigyan sila ng AI ng score (Hot, Warm o Cold) para alam mo kung sino ang uunahin.",
            )
          : say(
              "Every inquiry and chat becomes a lead here, followed from Inquiry all the way to Won.",
              "Bawat inquiry at chat ay nagiging lead dito, sinusubaybayan mula Inquiry hanggang Won.",
            ),
      },
      {
        target: "nav-inbox",
        title: "Messages",
        body: ai
          ? say(
              `Messenger chats and inquiries in one inbox. Once your Facebook Page is connected, the AI answers buyers day and night (${n(p.aiReplies)} replies a month), and you can take over any chat.`,
              `Messenger chats at inquiries sa iisang inbox. Kapag naka-connect na ang Facebook Page mo, sasagutin ng AI ang mga buyer araw at gabi (${n(p.aiReplies)} replies kada buwan), at pwede mong i-take over ang kahit anong chat.`,
            )
          : say(
              "Messenger chats and inquiries in one inbox. Reply to buyers yourself, all in one place.",
              "Messenger chats at inquiries sa iisang inbox. Dito mo sasagutin ang mga buyer.",
            ),
      },
      {
        target: "nav-settings",
        title: "Settings",
        body: say(
          "Connect your Facebook Page, invite your team and choose your plan here.",
          "Dito mo ikokonekta ang Facebook Page mo, mag-invite ng team at pumili ng plan.",
        ),
      },
      {
        target: "get-app",
        title: say("Get the app", "Kunin ang app"),
        body: say(
          "Install MyHomeSeller on your phone so new leads reach you anywhere.",
          "I-install ang MyHomeSeller sa phone mo para maabot ka ng mga bagong lead kahit saan.",
        ),
      },
    );
  } else if (due.tiers.length) {
    steps.push({
      title: say(`You're on ${p.name} now${name}!`, `Naka-${p.name} ka na${name}!`),
      body: say("Here's what your plan adds. It takes less than a minute.", "Ito ang mga dagdag sa plan mo. Wala pang isang minuto."),
    });
  }

  if (due.tiers.includes("basic") && !due.welcome) {
    steps.push(
      {
        title: say("AI replies on Messenger", "AI na sumasagot sa Messenger"),
        body: say(
          `Once your Facebook Page is connected, the AI answers buyers day and night, up to ${n(p.aiReplies)} replies a month, using only your listings. You can take over any chat.`,
          `Kapag naka-connect na ang Facebook Page mo, sasagutin ng AI ang mga buyer araw at gabi, hanggang ${n(p.aiReplies)} replies kada buwan, gamit lang ang mga listing mo. Pwede mong i-take over ang kahit anong chat.`,
        ),
        link: { href: "/app/integrations", label: say("Connect Facebook", "I-connect ang Facebook") },
      },
      {
        target: "nav-pipeline",
        title: say("Lead scores", "Lead scores"),
        body: say(
          "Every morning the AI scores each lead Hot, Warm or Cold from their chat, so you know who to call first.",
          "Tuwing umaga, binibigyan ng AI ng score ang bawat lead (Hot, Warm o Cold) mula sa chat nila, para alam mo kung sino ang uunahin.",
        ),
      },
    );
  }
  if (due.tiers.includes("basic")) {
    steps.push(
      {
        title: "Buyer Finder",
        body: say(
          `Open any listing and press Find Buyers to see which of your leads fit it: ${n(p.homeFinderBuyers)} buyers a month.`,
          `Buksan ang kahit anong listing at i-press ang Find Buyers para makita kung aling leads mo ang bagay dito: ${n(p.homeFinderBuyers)} buyers kada buwan.`,
        ),
      },
      {
        target: "pricing",
        title: say("Compare your price", "I-compare ang presyo mo"),
        body: say(
          `When you add a property, one button compares your price with similar listings nearby: ${n(p.priceChecks)} checks a month. You still decide the price.`,
          `Pag nag-add ka ng property, isang button lang para i-compare ang presyo mo sa mga katulad na listing sa paligid: ${n(p.priceChecks)} checks kada buwan. Ikaw pa rin ang magdedesisyon ng presyo.`,
        ),
      },
      {
        target: "ask",
        title: "Ask MyHomeSeller",
        body: say(
          "Ask about your listings and leads in plain words, like \"Who should I call today?\"",
          "Magtanong tungkol sa listings at leads mo, gaya ng \"Sino ang dapat kong tawagan ngayon?\"",
        ),
      },
    );
  }

  if (due.tiers.includes("pro")) {
    steps.push(
      {
        target: "follow-ups",
        title: "Follow-up Assistant",
        body: say(
          "Lists the buyers and sellers who've gone quiet and writes each one a message for you to send.",
          "Inililista ang mga buyer at seller na tumahimik at sinusulatan ang bawat isa ng message na ikaw ang magse-send.",
        ),
      },
      {
        target: "marketing",
        title: "Marketing Agent",
        body: say(
          `Make video ads from your listing photos (${n(p.videoAds)} a month), post them to your Page and see how each post does.`,
          `Gumawa ng video ads mula sa photos ng listing mo (${n(p.videoAds)} kada buwan), i-post sa Page mo at tingnan kung paano nag-perform ang bawat post.`,
        ),
      },
      ...(ctx.canManage
        ? [
            {
              title: say("AI negotiation", "AI negotiation"),
              body: say(
                "The AI can negotiate on Messenger. Set the lowest price you'd accept on each listing: it never goes below it, and offers under your approved price wait for you.",
                "Kaya nang makipag-negotiate ng AI sa Messenger. I-set ang pinakamababang presyo na tatanggapin mo sa bawat listing: hindi ito bababa doon, at hihintayin ka sa mga offer na mas mababa sa approved price mo.",
              ),
              link: { href: "/app/properties", label: say("Set lowest prices", "I-set ang lowest prices") },
            },
          ]
        : []),
    );
  }

  if (due.tiers.includes("agency")) {
    steps.push(
      {
        title: say("Room for your whole team", "May lugar para sa buong team mo"),
        body: say(
          `Up to ${n(p.teamMembers)} people, ${n(p.aiReplies)} AI replies, ${n(p.homeFinderBuyers)} Buyer Finder buyers and ${n(p.priceChecks)} price checks a month.`,
          `Hanggang ${n(p.teamMembers)} tao, ${n(p.aiReplies)} AI replies, ${n(p.homeFinderBuyers)} Buyer Finder buyers at ${n(p.priceChecks)} price checks kada buwan.`,
        ),
        ...(ctx.canManage ? { link: { href: "/app/team", label: say("Invite your team", "Mag-invite ng team") } } : {}),
      },
    );
  }

  if (!steps.length) return [];
  steps.push({
    title: say("You're all set", "Ready ka na"),
    body: say(
      "Take this tour again anytime from your Account page.",
      "Pwede mong ulitin ang tour na ito anytime sa Account page mo.",
    ),
  });
  return steps;
}
