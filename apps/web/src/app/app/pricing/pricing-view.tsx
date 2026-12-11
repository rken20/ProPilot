"use client";

import { useSay } from "@/components/lang";
import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { ExternalLink } from "lucide-react";
import { Alert, Field, IconTile, IconTitle, Input, Select, buttonClass, cx } from "@/components/ui";
import { Icon3d, type Icon3dName } from "@/components/icon-3d";
import { SubmitButton } from "@/components/submit-button";
import { formatPeso } from "@/lib/money";
import { ASKING_TO_SALE, CONDITIONS, CONDITION_LABEL, PRICING_DISCLAIMER, PRICING_TYPES, PRICING_TYPE_LABEL, priceStanding, type PriceStanding, type PricingReport } from "@/lib/pricing-advisor";
import { PRICE_CHECK_CREDITS, priceCheckPayment } from "@/lib/credit-rules";
import { checkPrice, setAskingPrice, type PriceState } from "./actions";

type Property = { id: string; name: string; priceMinor: number };

type Option = { key: keyof PricingReport["options"]; name: string; note: [english: string, taglish: string]; icon: Icon3dName; tile: string };
/** Reports since 27 Nov 2026: the options start from the expected selling price, not the asking price. */
const OPTIONS: Option[] = [
  { key: "fast", name: "Sell fast", note: ["Just under what similar homes actually sell for. Draws offers quickly.", "Bahagyang mas mababa sa talagang bentahan ng mga katulad na bahay. Mabilis makakuha ng offers."], icon: "rocket", tile: "bg-tile-mint" },
  { key: "market", name: "List price", note: ["What similar homes sell for, plus about 5% room to negotiate.", "Ang karaniwang bentahan, may dagdag na mga 5% para sa tawaran."], icon: "target", tile: "bg-tile-lavender" },
  { key: "premium", name: "Premium price", note: ["The typical asking price nearby. For new or renovated homes; it may take longer to sell.", "Ang karaniwang asking price sa malapit. Para sa bago o renovated; baka mas matagal bago mabenta."], icon: "trophy", tile: "bg-tile-peach" },
];
/** Older saved reports (shown again for 30 days) were built around the asking price. */
const OLD_OPTIONS: Option[] = [
  { key: "fast", name: "Sell fast", note: ["A competitive price to attract buyers quickly.", "Competitive na presyo para mabilis makaakit ng buyers."], icon: "rocket", tile: "bg-tile-mint" },
  { key: "market", name: "Market price", note: ["Balanced, in line with similar listings.", "Balanse, kapantay ng mga katulad na listing."], icon: "target", tile: "bg-tile-lavender" },
  { key: "premium", name: "Premium price", note: ["A higher asking price. It may take longer to sell.", "Mas mataas na asking price. Baka mas matagal bago mabenta."], icon: "trophy", tile: "bg-tile-peach" },
];

const CONFIDENCE = {
  good: { label: "Good data", tone: "bg-tile-mint text-brand-700" },
  fair: { label: "Some data", tone: "bg-tile-lemon text-brass-700" },
  low: { label: "Little data", tone: "bg-hot-50 text-hot" },
} as const;

export function PricingAdvisor({
  canRun,
  used,
  limit,
  credits,
  canSeeBilling,
  property,
  initial,
}: {
  canRun: boolean;
  /** Checks counted against this month's allowance. */
  used: number;
  limit: number | null;
  /** AI credits the business holds, for checks past the allowance. */
  credits: number;
  canSeeBilling: boolean;
  property: Property | null;
  /** From the listing, when checking one: its address, type, size and rooms. */
  initial: { location: string; type: string; floorArea?: string; lotArea?: string; bedrooms?: string; bathrooms?: string };
}) {
  const say = useSay();
  const [state, action] = useActionState<PriceState, FormData>(checkPrice.bind(null, property?.id ?? null), {});
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const left = limit === null ? null : Math.max(0, limit - used);
  const payment = priceCheckPayment(left, credits);
  const standing = state.report && property ? priceStanding(state.report, property.priceMinor, state.input) : null;
  // On a phone the report lands below the form, so bring it into view when it arrives.
  const reportRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.report) reportRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [state.report]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <form action={action} className="h-fit space-y-4 rounded-[1.5rem] border border-line bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
        {property ? (
          <p className="rounded-xl bg-tile-lavender px-3 py-2 text-sm">
            {say("Checking the price of", "Chine-check ang presyo ng")} <span className="font-semibold">{property.name}</span>
            {say(", now listed at", ", na naka-list ngayon sa")} <span className="font-semibold">{formatPeso(property.priceMinor)}</span>.
          </p>
        ) : null}
        <Field label="Address or area" htmlFor="location" error={e.location} hint={say("The barangay or subdivision, the town or city, and the province.", "Barangay o subdivision, town o city, at province.")}>
          <Input id="location" name="location" defaultValue={v.location ?? initial.location} placeholder="Greenwoods, Santa Barbara, Iloilo" required />
        </Field>
        <Field label="Property type" htmlFor="type" error={e.type}>
          <Select id="type" name="type" defaultValue={v.type || initial.type || "house_and_lot"}>
            {PRICING_TYPES.map((t) => (
              <option key={t} value={t}>
                {PRICING_TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Floor area (sqm)" htmlFor="floorArea" error={e.floorArea}>
            <Input id="floorArea" name="floorArea" inputMode="decimal" defaultValue={v.floorArea ?? initial.floorArea} placeholder="120" />
          </Field>
          <Field label="Lot area (sqm)" htmlFor="lotArea" error={e.lotArea}>
            <Input id="lotArea" name="lotArea" inputMode="decimal" defaultValue={v.lotArea ?? initial.lotArea} placeholder="150" />
          </Field>
          <Field label="Bedrooms" htmlFor="bedrooms" error={e.bedrooms}>
            <Input id="bedrooms" name="bedrooms" inputMode="numeric" defaultValue={v.bedrooms ?? initial.bedrooms} placeholder="3" />
          </Field>
          <Field label="Bathrooms" htmlFor="bathrooms" error={e.bathrooms}>
            <Input id="bathrooms" name="bathrooms" inputMode="numeric" defaultValue={v.bathrooms ?? initial.bathrooms} placeholder="2" />
          </Field>
        </div>
        <Field label="Condition" htmlFor="condition" error={e.condition}>
          <Select id="condition" name="condition" defaultValue={v.condition || "good"}>
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {CONDITION_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
        {state.error ? <Alert>{state.error}</Alert> : null}
        {payment === "credits" ? <input type="hidden" name="useCredits" value="yes" /> : null}
        <SubmitButton className="w-full" pendingText={say("Researching prices… up to a minute", "Nagre-research ng presyo… hanggang isang minuto")} disabled={!canRun || payment === "none"}>
          {property ? say("Compare my price nearby", "I-compare ang presyo ko") : "Check the price"}
          {payment === "credits" ? ` (${PRICE_CHECK_CREDITS} AI credits)` : ""}
        </SubmitButton>
        <p className="text-center text-xs text-muted tabular-nums">
          <ChecksLeft left={left} limit={limit} credits={credits} canSeeBilling={canSeeBilling} />
        </p>
      </form>

      <div ref={reportRef} className="min-w-0 scroll-mt-24">
        {state.report ? (
          <>
            {state.reusedAt ? (
              <p
                role="status"
                className="mb-3 rounded-xl bg-tile-sky px-4 py-3 text-sm text-ink/85"
              >
                {say(
                  `This is your price check from ${new Date(state.reusedAt).toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" })} for the same details, so it wasn't counted again. A check for the same details is reused for 30 days.`,
                  `Ito ang price check mo noong ${new Date(state.reusedAt).toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" })} para sa parehong details, kaya hindi na ulit binilang. Ginagamit ulit ang check para sa parehong details sa loob ng 30 araw.`,
                )}
              </p>
            ) : null}
            {state.charged ? (
              <p role="status" className="mb-3 rounded-xl bg-tile-lemon px-4 py-3 text-sm text-ink/85">
                {say(`This check took ${state.charged} AI credits.`, `${state.charged} AI credits ang nagamit sa check na ito.`)}
              </p>
            ) : null}
            <PriceReport report={state.report} property={property} standing={standing} />
          </>
        ) : (
          <div className="grid h-full min-h-72 place-items-center rounded-[1.5rem] border-2 border-dashed border-grape-100 p-8 text-center">
            <div>
              <IconTile name="money" tone="lemon" size={72} className="mx-auto" />
              <p className="mt-3 text-lg font-bold">{say("Your price report shows up here", "Dito lalabas ang price report mo")}</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted">
                {say("The expected selling price, asking prices nearby, the price per square meter, prices to choose from, and a link to every comparable listing the AI used.", "Inaasahang bentahan, mga asking price sa malapit, presyo per square meter, mga presyong mapagpipilian, at link sa bawat comparable listing na ginamit ng AI.")}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** How many checks are left this month, or what a check costs once they're used. */
export function ChecksLeft({ left, limit, credits, canSeeBilling }: { left: number | null; limit: number | null; credits: number; canSeeBilling: boolean }) {
  const say = useSay();
  const payment = priceCheckPayment(left, credits);
  if (left === null) return <>{say("Unlimited price checks on your plan.", "Unlimited ang price checks sa plan mo.")}</>;
  if (payment === "plan") return <>{say(`${left} of ${limit} price checks left this month.`, `${left} sa ${limit} price checks na lang ngayong buwan.`)}</>;
  if (payment === "credits")
    return (
      <>
        {say(
          `This month's ${limit} checks are used. Each check now takes ${PRICE_CHECK_CREDITS} AI credits: you have ${credits.toLocaleString("en-PH")}.`,
          `Nagamit na ang ${limit} checks ngayong buwan. ${PRICE_CHECK_CREDITS} AI credits na ang bawat check: may ${credits.toLocaleString("en-PH")} ka pa.`,
        )}
      </>
    );
  return (
    <>
      {say(
        `This month's ${limit} checks are used. They renew on the 1st. Until then a check takes ${PRICE_CHECK_CREDITS} AI credits.`,
        `Nagamit na ang ${limit} checks ngayong buwan. Magre-renew sa a-uno. Hanggang doon, ${PRICE_CHECK_CREDITS} AI credits ang bawat check.`,
      )}{" "}
      {canSeeBilling ? (
        <Link href="/app/billing#credits" className="font-bold text-grape-700 hover:underline">
          {say("Add AI credits", "Magdagdag ng AI credits")}
        </Link>
      ) : null}
    </>
  );
}

const STANDING_TONE = { same: "bg-tile-mint", above: "bg-tile-peach", below: "bg-tile-sky" } as const;

/** Where the owner's price stands against the listings in the report. Every figure is worked out from them, in code. */
export function PriceStandingCard({ standing, report }: { standing: PriceStanding; report: PricingReport }) {
  const say = useSay();
  const p = Math.abs(standing.percent);
  const headline =
    standing.versus === "same"
      ? say("Your price is in line with similar listings nearby", "Kapantay ng mga katulad na listing sa malapit ang presyo mo")
      : standing.versus === "above"
        ? say(`Your price is ${p}% above the typical asking price nearby`, `${p}% na mas mataas ang presyo mo kaysa sa karaniwang asking price sa malapit`)
        : say(`Your price is ${p}% below the typical asking price nearby`, `${p}% na mas mababa ang presyo mo kaysa sa karaniwang asking price sa malapit`);
  const range = `${formatPeso(report.range.low)} ${say("to", "hanggang")} ${formatPeso(report.range.high)}`;
  const inRange =
    standing.inRange === "above"
      ? say(`That is above what most similar listings ask (${range}). It may take longer to sell, and buyers may bargain harder.`, `Mas mataas ito kaysa sa hinihingi ng karamihan ng katulad na listing (${range}). Baka mas matagal mabenta, at baka mas tumawad ang buyers.`)
      : standing.inRange === "below"
        ? say(`That is below what most similar listings ask (${range}). It may sell faster. Check that you aren't asking too little.`, `Mas mababa ito kaysa sa hinihingi ng karamihan ng katulad na listing (${range}). Baka mas mabilis mabenta. I-check lang kung hindi masyadong mababa.`)
        : say(`That is inside what most similar listings ask (${range}).`, `Pasok ito sa hinihingi ng karamihan ng katulad na listing (${range}).`);
  const c = standing.cheaper;
  return (
    <section aria-labelledby="standing-title" className={cx("rounded-[1.5rem] p-5 sm:p-6", STANDING_TONE[standing.versus])}>
      <IconTitle id="standing-title" icon="chart" size={26} className="text-sm font-bold text-ink/80">
        {say("How your price compares", "Paano nagko-compare ang presyo mo")}
      </IconTitle>
      <p className="mt-2 text-[1.35rem] leading-snug font-extrabold tracking-tight">{headline}</p>
      <dl className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-xs font-medium text-ink/70">{say("Your price", "Presyo mo")}</dt>
          <dd className="mt-0.5 text-lg font-extrabold tracking-tight tabular-nums">{formatPeso(standing.priceMinor)}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-ink/70">{say("Typical asking price nearby", "Karaniwang asking price sa malapit")}</dt>
          <dd className="mt-0.5 text-lg font-extrabold tracking-tight tabular-nums">{formatPeso(standing.typicalAsking)}</dd>
        </div>
      </dl>
      <ul className="mt-4 space-y-1.5 text-sm text-ink/85">
        <li>{inRange}</li>
        {c ? (
          <li>
            {c.by === "sqm"
              ? say(`${c.count} of ${c.of} similar listings ask less per square meter than you do.`, `${c.count} sa ${c.of} katulad na listing ang mas mababa ang presyo per square meter kaysa sa iyo.`)
              : say(`${c.count} of ${c.of} similar listings ask less than you do.`, `${c.count} sa ${c.of} katulad na listing ang mas mababa ang presyo kaysa sa iyo.`)}
          </li>
        ) : null}
        {report.confidence === "low" ? <li>{say("Few similar listings were found, so treat this as a rough guide.", "Kaunti lang ang nahanap na katulad na listing, kaya rough guide lang ito.")}</li> : null}
      </ul>
      <p className="mt-3 text-xs text-ink/70">{say("These are asking prices, not sold prices. Every listing used is linked below. You decide the price.", "Asking prices ito, hindi sold prices. Naka-link sa ibaba ang bawat listing na ginamit. Ikaw ang magdedesisyon ng presyo.")}</p>
    </section>
  );
}

/** The report. On a listing each option can be set as its price; on Add a Property, `onPick` puts it in the price field. */
export function PriceReport({ report, property, onPick, standing }: { report: PricingReport; property: Property | null; onPick?: (priceMinor: number) => void; standing?: PriceStanding | null }) {
  const say = useSay();
  const c = CONFIDENCE[report.confidence];
  const web = report.comparables.filter((x) => x.source === "web").length;
  const current = report.expectedSale !== undefined;
  const options = (current ? OPTIONS : OLD_OPTIONS).flatMap((o) => {
    const price = report.options[o.key];
    return price === null ? [] : [{ ...o, price }];
  });
  return (
    <div className="pp-enter space-y-5">
      {standing ? <PriceStandingCard standing={standing} report={report} /> : null}
      <section aria-labelledby="options-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <IconTitle id="options-title" icon="target" size={26} className="text-xl font-extrabold tracking-tight">
            {standing ? say("Prices you could ask", "Mga presyong pwede mong hingin") : "Pick your asking price"}
          </IconTitle>
          <span className={cx("rounded-full px-2.5 py-1 text-xs font-bold", c.tone)}>{c.label}</span>
        </div>
        <div className={cx("mt-3 grid grid-cols-1 gap-3", options.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
          {options.map((o) => (
            <div key={o.key} className={cx("flex flex-col rounded-[var(--radius-tile)] p-5", o.tile)}>
              <Icon3d name={o.icon} size={40} />
              <p className="mt-3 text-sm font-bold text-ink/80">{o.name}</p>
              <p className="mt-0.5 text-[1.6rem] leading-tight font-extrabold tracking-tight">{formatPeso(o.price)}</p>
              <p className="mt-1 flex-1 text-xs text-ink/70">{say(...o.note)}</p>
              {onPick ? (
                <button type="button" onClick={() => onPick(o.price)} className={cx(buttonClass("secondary"), "mt-4 w-full")}>
                  Use this price
                </button>
              ) : property ? (
                <form action={setAskingPrice.bind(null, property.id, o.price)} className="mt-4">
                  <SubmitButton variant="secondary" className="w-full" pendingText="Saving…">
                    Set as asking price
                  </SubmitButton>
                </form>
              ) : null}
            </div>
          ))}
        </div>
        {current && report.options.premium === null ? (
          <p className="mt-3 text-sm text-muted">
            {say(
              "No premium price this time: there are too few listings to support one, or the property isn't new. Asking above the list price here would likely just sit.",
              "Walang premium price ngayon: kulang ang listings para suportahan ito, o hindi bago ang property. Malamang matatagalan lang kung mas mataas pa sa list price.",
            )}
          </p>
        ) : null}
        {property || onPick ? null : (
          <p className="mt-3 text-sm text-muted">
            {say("To set one of these on a listing, open the listing and choose", "Para i-set ang isa sa mga ito sa listing, buksan ang listing at piliin ang")}{" "}
            <span className="font-semibold text-ink">Compare my price nearby</span>
            {say(", or", ", o")}{" "}
            <Link href="/app/properties/new" className="font-bold text-grape-700 hover:underline">
              {say("add a property", "mag-add ng property")}
            </Link>{" "}
            {say("with the price you pick.", "gamit ang presyong napili mo.")}
          </p>
        )}
      </section>

      <section className="rounded-[1.5rem] border border-line bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
        <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
          {current ? (
            <div>
              <dt className="text-sm text-muted">{say("Expected selling price", "Inaasahang bentahan")}</dt>
              <dd className="mt-1 text-xl font-extrabold tracking-tight">{say("About", "Mga")} {formatPeso(report.expectedSale!)}</dd>
              <dd className="mt-0.5 text-xs text-muted">
                {say(
                  `Asking prices here usually close about ${Math.round(ASKING_TO_SALE * 100)}% lower. Typical asking price nearby: ${formatPeso(report.typicalAsking!)}.`,
                  `Kadalasang nagsasara ang bentahan nang mga ${Math.round(ASKING_TO_SALE * 100)}% na mas mababa sa asking price. Karaniwang asking price sa malapit: ${formatPeso(report.typicalAsking!)}.`,
                )}
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="text-sm text-muted">{current ? say("Asking prices nearby", "Mga asking price sa malapit") : "Estimated price range"}</dt>
            <dd className="mt-1 text-xl font-extrabold tracking-tight">
              {formatPeso(report.range.low)} to {formatPeso(report.range.high)}
            </dd>
            <dd className="mt-0.5 text-xs text-muted">
              {report.basis === "comparables"
                ? say(
                    `From ${report.pricePerSqm?.count} comparable listings with both a price and ${report.pricePerSqm?.of === "lot" ? "a lot area" : "an area"}.`,
                    `Mula sa ${report.pricePerSqm?.count} comparable listings na may presyo at ${report.pricePerSqm?.of === "lot" ? "lot area" : "area"}.`,
                  )
                : report.basis === "prices"
                  ? say("Most listings nearby didn't show an area, so this is the typical asking price of similar listings. Treat it as a guide.", "Karamihan ng listing sa malapit ay walang nakalagay na area, kaya ito ang karaniwang asking price ng mga katulad na listing. Gawin lang itong guide.")
                  : say("Too few similar listings are online here, so this is the AI's rough estimate. Treat it with care.", "Kaunti lang ang katulad na listing online dito, kaya rough estimate lang ito ng AI. Mag-ingat sa paggamit.")}
            </dd>
          </div>
          {report.pricePerSqm ? (
            <div>
              <dt className="text-sm text-muted">{report.pricePerSqm.of === "lot" ? "Price per square meter of lot nearby" : "Price per square meter nearby"}</dt>
              <dd className="mt-1 text-xl font-extrabold tracking-tight">{formatPeso(report.pricePerSqm.median)}</dd>
              <dd className="mt-0.5 text-xs text-muted tabular-nums">
                {say("Mostly between", "Kadalasan nasa pagitan ng")} {formatPeso(report.pricePerSqm.low)} {say("and", "at")} {formatPeso(report.pricePerSqm.high)}
              </dd>
            </div>
          ) : null}
        </dl>
        {report.adjustment.percent !== 0 && report.adjustment.reason ? (
          <p className="mt-4 rounded-xl bg-surface px-3 py-2 text-sm">
            <span className="font-semibold">
              {report.adjustment.percent > 0 ? "+" : ""}
              {report.adjustment.percent}% for this property:
            </span>{" "}
            {report.adjustment.reason}
          </p>
        ) : null}
        {report.advantages.length ? (
          <div className="mt-4">
            <h3 className="text-sm font-bold">Location advantages</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-ink/85">
              {report.advantages.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {report.caveats.length ? (
          <ul className="mt-4 space-y-1 text-xs text-muted">
            {report.caveats.map((a) => (
              <li key={a}>Note: {a}</li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="rounded-[1.5rem] border border-line bg-white p-5 shadow-[var(--shadow-card)] sm:p-6" aria-labelledby="comps-title">
        <IconTitle id="comps-title" icon="houses" size={24} className="text-lg font-extrabold tracking-tight">
          Similar properties listed now
        </IconTitle>
        {report.comparedArea ? (
          <p className="mt-0.5 text-sm">
            {say("Compared with listings in", "Ikinumpara sa listings sa")} <span className="font-semibold">{report.comparedArea}</span>.
          </p>
        ) : null}
        <p className="mt-0.5 text-sm text-muted">
          {web} found online{report.comparables.length > web ? `, ${report.comparables.length - web} on MyHomeSeller` : ""}. Open any of them to check it yourself.
        </p>
        <ul className="mt-3 divide-y divide-line">
          {report.comparables.map((x) => (
            <li key={x.url} className="py-3">
              <a
                href={x.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="group flex items-start justify-between gap-4 rounded-xl hover:bg-grape-50 sm:-mx-2 sm:px-2"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-semibold group-hover:text-grape-700">
                    <span className="truncate">{x.title}</span>
                    <ExternalLink className="size-3.5 shrink-0 text-muted" aria-hidden />
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {[
                      x.location,
                      x.areaSqm ? `${x.areaSqm.toLocaleString("en-PH")} sqm` : null,
                      x.listed ? `listed ${x.listed}` : null,
                      x.kind === "developer" ? "new from a developer" : null,
                      x.notCounted ? "not counted in the prices" : null,
                      x.source === "myhomeseller" ? "on MyHomeSeller" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block text-sm font-bold">{formatPeso(x.priceMinor)}</span>
                  {x.pricePerSqmMinor ? <span className="block text-xs text-muted">{formatPeso(x.pricePerSqmMinor)} / sqm</span> : null}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <p className="rounded-xl bg-tile-lemon px-4 py-3 text-xs text-ink/80">{PRICING_DISCLAIMER}</p>
    </div>
  );
}
