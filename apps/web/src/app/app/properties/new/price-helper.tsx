"use client";

import { useSay } from "@/components/lang";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { Alert, Label, Select, buttonClass, cx } from "@/components/ui";
import { Icon3d } from "@/components/icon-3d";
import { PRICE_CHECK_CREDITS, priceCheckPayment } from "@/lib/credit-rules";
import { pesosToCentavos } from "@/lib/money";
import { CONDITIONS, CONDITION_LABEL, PRICING_TYPES, priceStanding, type PricingInput, type PricingReport } from "@/lib/pricing-advisor";
import { checkPrice } from "../../pricing/actions";
import { ChecksLeft, PriceReport } from "../../pricing/pricing-view";

export type PriceHelperPlan =
  /** The plan has no price checks: show what they do and where to get them. */
  | { kind: "upgrade"; canSeeBilling: boolean }
  /** `left`: checks left this month (null = no limit). `credits`: AI credits held, for checks past that. */
  | { kind: "ready"; left: number | null; limit: number | null; credits: number; canSeeBilling: boolean };

/** The form's own boxes this reads. They belong to the property form, not to this panel. */
const outer = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)?.value.trim() ?? "";

/**
 * "Compare my price nearby" inside Add a Property: one click. It reads the
 * location, type, price, size and rooms the owner already typed, finds similar
 * listings for sale nearby, and says how the owner's price compares. "Use this
 * price" only fills the price field: the owner can still type any price, and
 * nothing is saved until they press Save property.
 *
 * It sits inside the property form, so it has no <form> of its own and its one
 * input has no name: it is never sent with the property.
 */
export function PriceHelper({ plan }: { plan: PriceHelperPlan }) {
  const say = useSay();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ report: PricingReport; input: PricingInput } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [left, setLeft] = useState(plan.kind === "ready" ? plan.left : null);
  const [credits, setCredits] = useState(plan.kind === "ready" ? plan.credits : 0);
  // The selling price as it is typed, so the comparison follows it without another check.
  const [price, setPrice] = useState<number | null>(null);
  const condition = useRef<HTMLSelectElement>(null);
  const uid = useId();

  useEffect(() => {
    const el = document.getElementById("price") as HTMLInputElement | null;
    if (!el) return;
    const read = () => setPrice(pesosToCentavos(el.value));
    read();
    el.addEventListener("input", read);
    return () => el.removeEventListener("input", read);
  }, []);

  if (plan.kind === "upgrade") {
    return (
      <div className="rounded-[1.25rem] border border-grape-100 bg-grape-50/60">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left">
          <Icon3d name="money" size={40} />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink">{say("Is your price right for the area?", "Tama ba ang presyo mo para sa lugar?")}</span>
            <span className="block text-sm text-muted">
              {say("One click compares your price with similar listings for sale nearby. Part of the Basic, Pro and Agency plans.", "Isang click lang para i-compare ang presyo mo sa mga katulad na listing sa malapit. Kasama sa Basic, Pro at Agency plans.")}
            </span>
          </span>
          <ChevronDown className={cx("size-5 shrink-0 text-muted transition-transform duration-200", open && "rotate-180")} aria-hidden />
        </button>
        {open ? (
          <div className="pp-fade border-t border-grape-100 p-4 text-sm">
            <p className="text-ink/85">
              {say(
                "Basic includes 2 price checks a month, Pro 5 and Agency 20. Each one finds similar listings in the same area, or in nearby towns when there are few, tells you how your price compares, and suggests a Sell fast, List and Premium price with a link to every listing it used.",
                "May 2 price checks kada buwan ang Basic, 5 ang Pro at 20 ang Agency. Bawat isa, naghahanap ng mga katulad na listing sa parehong area, o sa mga kalapit na bayan kapag kaunti lang, sinasabi kung paano nagko-compare ang presyo mo, at nagsa-suggest ng Sell fast, List at Premium price na may link sa bawat listing na ginamit.",
              )}
            </p>
            {plan.canSeeBilling ? (
              <Link href="/app/billing" className={cx(buttonClass("primary"), "mt-3")}>
                {say("See the plans", "Tingnan ang plans")}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  const payment = priceCheckPayment(left, credits);

  function run() {
    if (pending || payment === "none") return;
    setError(null);
    setNote(null);
    const location = outer("location");
    const type = outer("type");
    if (!location) return setError(say("Type the property's location in the form first: the barangay, town or city, and province.", "I-type muna ang location ng property sa form: barangay, town o city, at province."));
    if (!(PRICING_TYPES as readonly string[]).includes(type)) return setError(say("Price comparison covers condos, houses, townhouses and lots.", "Para sa condo, house, townhouse at lot ang price comparison."));
    if (type === "lot" ? !outer("lotArea") : !outer("floorArea"))
      return setError(
        type === "lot"
          ? say("Add the lot area under Size and rooms first, so it can compare lots of a similar size.", "Ilagay muna ang lot area sa Size at rooms, para maikumpara sa mga lot na kasinlaki.")
          : say("Add the floor area under Size and rooms first, so it can compare homes of a similar size.", "Ilagay muna ang floor area sa Size at rooms, para maikumpara sa mga bahay na kasinlaki."),
      );
    const form = new FormData();
    form.set("location", location);
    form.set("type", type);
    for (const k of ["floorArea", "lotArea", "bedrooms", "bathrooms"]) form.set(k, outer(k));
    form.set("condition", condition.current?.value ?? "good");
    if (payment === "credits") form.set("useCredits", "yes");
    start(async () => {
      // A failed or timed-out check must not take the half-filled form down with it.
      let res: Awaited<ReturnType<typeof checkPrice>>;
      try {
        res = await checkPrice(null, {}, form);
      } catch {
        setError(say("The price check didn't finish. Your form is safe. Try again in a moment.", "Hindi natapos ang price check. Safe ang form mo. Subukan ulit maya-maya."));
        return;
      }
      const problems = Object.values(res.fieldErrors ?? {});
      if (problems.length) setError(problems.join(" "));
      if (res.error) setError(res.error);
      if (res.report && res.input) {
        setResult({ report: res.report, input: res.input });
        setPicked(null);
        if (res.reusedAt) setNote(say("This is your check from earlier for the same details, so it wasn't counted again.", "Ito ang check mo kanina para sa parehong details, kaya hindi na ulit binilang."));
        else if (res.charged) {
          setCredits((n) => Math.max(0, n - res.charged!));
          setNote(say(`This check took ${res.charged} AI credits.`, `${res.charged} AI credits ang nagamit sa check na ito.`));
        } else setLeft((n) => (n === null ? null : Math.max(0, n - 1)));
      }
    });
  }

  function pick(priceMinor: number) {
    const input = document.getElementById("price") as HTMLInputElement | null;
    if (!input) return;
    input.value = Math.round(priceMinor / 100).toLocaleString("en-PH");
    // Let the financing section, and the comparison above, follow the new price.
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
    input.scrollIntoView({ behavior: "smooth", block: "center" });
    setPicked(priceMinor);
  }

  const standing = result && price ? priceStanding(result.report, price, result.input) : null;

  return (
    <div className="rounded-[1.25rem] border border-grape-100 bg-grape-50/60 p-4" data-tour="compare-price">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Icon3d name="money" size={40} />
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-semibold text-ink">{say("Is your price right for the area?", "Tama ba ang presyo mo para sa lugar?")}</p>
          <p className="text-sm text-muted">
            {say("One click compares your price with similar listings for sale nearby. You choose whether to change it.", "Isang click lang para i-compare ang presyo mo sa mga katulad na listing sa malapit. Ikaw ang bahala kung babaguhin mo.")}
          </p>
        </div>
        <div className="w-full sm:w-44">
          <Label htmlFor={`${uid}-cond`}>{say("Condition", "Kondisyon")}</Label>
          <Select id={`${uid}-cond`} ref={condition} defaultValue="good">
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {CONDITION_LABEL[c]}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={run} disabled={pending || payment === "none"} className={buttonClass("primary")}>
          {pending
            ? say("Comparing prices… up to a minute", "Kino-compare ang presyo… hanggang isang minuto")
            : `${result ? say("Compare again", "I-compare ulit") : say("Compare my price nearby", "I-compare ang presyo ko")}${payment === "credits" ? ` (${PRICE_CHECK_CREDITS} AI credits)` : ""}`}
        </button>
        <span className="text-xs text-muted tabular-nums">
          <ChecksLeft left={left} limit={plan.limit} credits={credits} canSeeBilling={plan.canSeeBilling} />
        </span>
      </div>
      {error ? (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {result ? (
        <div className="pp-fade mt-4 space-y-4 border-t border-grape-100 pt-4" aria-live="polite">
          {note ? (
            <p role="status" className="rounded-xl bg-tile-sky px-4 py-3 text-sm text-ink/85">
              {note}
            </p>
          ) : null}
          {!price ? (
            <p className="rounded-xl bg-tile-lemon px-4 py-3 text-sm text-ink/85">
              {say("Type your selling price above to see how it compares. Or use one of the prices below.", "I-type ang selling price mo sa itaas para makita kung paano ito nagko-compare. O gamitin ang isa sa mga presyo sa ibaba.")}
            </p>
          ) : null}
          {picked !== null ? (
            <Alert tone="success">
              {say("Put in the price field. You can still change it to any price you like before saving.", "Nailagay na sa price field. Pwede mo pa itong palitan ng kahit anong presyo bago mag-save.")}
            </Alert>
          ) : null}
          <PriceReport report={result.report} property={null} onPick={pick} standing={standing} />
        </div>
      ) : null}
    </div>
  );
}
