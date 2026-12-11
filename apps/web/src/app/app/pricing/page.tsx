import { appSay } from "@/lib/lang-server";
import Link from "next/link";
import { can } from "@propilot/shared";
import { IconTitle, PageHeader, buttonClass } from "@/components/ui";
import { Icon3d } from "@/components/icon-3d";
import { requireBusiness } from "@/lib/auth";
import { priceChecksThisMonth } from "@/lib/plan-limits";
import { creditBalance } from "@/lib/ai-credits";
import { sizeValues } from "@/lib/property-size";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPeso } from "@/lib/money";
import { businessPlan } from "@/lib/plan";
import { PRICING_TYPES, PRICING_TYPE_LABEL, type PricingReport } from "@/lib/pricing-advisor";
import { createClient } from "@/lib/supabase/server";
import { timeAgo } from "@/lib/time";
import { PricingAdvisor } from "./pricing-view";

// A price check searches the web and can take most of a minute.
export const maxDuration = 60;

export default async function PricingPage({ searchParams }: PageProps<"/app/pricing">) {
  const say = await appSay();
  const sp = await searchParams;
  const biz = await requireBusiness();
  const plan = await businessPlan(biz.businessId);
  const supabase = await createClient();
  const propertyId = typeof sp.property === "string" && /^[0-9a-f-]{36}$/i.test(sp.property) ? sp.property : null;

  const header = (
    <PageHeader icon3d="money" tone="lemon"
      title="Pricing Advisor"
      description={say("Tell it about a property and the AI researches similar listings nearby, shows how your price compares, and suggests a price range and three asking prices. You decide the final price.", "Ikwento ang property at ire-research ng AI ang mga katulad na listing sa malapit, ipapakita kung paano nagko-compare ang presyo mo, at magsa-suggest ng price range at tatlong asking price. Ikaw pa rin ang magde-decide ng final price.")}
    />
  );

  if (plan.priceChecks === 0) {
    return (
      <>
        {header}
        <section className="flex flex-wrap items-center gap-5 rounded-[1.5rem] bg-tile-lavender p-6 sm:p-8">
          <Icon3d name="money" size={72} />
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="text-xl font-extrabold tracking-tight">{say("Part of the Basic, Pro and Agency plans", "Kasama sa Basic, Pro at Agency plans")}</h2>
            <p className="mt-1 max-w-xl text-sm text-ink/80">
              {say(
                "Basic includes 2 price checks a month, Pro 5 and Agency 20. Each one finds comparable listings in the same area, tells you how your price compares, and gives you the expected selling price and a Sell fast, List and Premium price, with a link to every listing it used.",
                "May 2 price checks kada buwan ang Basic, 5 ang Pro at 20 ang Agency. Bawat isa, naghahanap ng comparable listings sa parehong area, sinasabi kung paano nagko-compare ang presyo mo, at nagbibigay ng inaasahang bentahan at Sell fast, List at Premium price, na may link sa bawat listing na ginamit.",
              )}
            </p>
          </div>
          {can(biz.role, "billing.view") ? (
            <Link href="/app/billing" className={buttonClass("primary")}>
              {say("See the plans", "Tingnan ang plans")}
            </Link>
          ) : null}
        </section>
      </>
    );
  }

  const [{ data: property }, { count: used }, { data: recent }] = await Promise.all([
    propertyId
      ? supabase.from("properties").select("id, name, type, location, price_minor, floor_area_sqm, lot_area_sqm, bedrooms, bathrooms").eq("id", propertyId).eq("business_id", biz.businessId).maybeSingle()
      : Promise.resolve({ data: null }),
    priceChecksThisMonth(supabase, biz.businessId).then((count) => ({ count })),
    supabase.from("price_checks").select("id, input, result, created_at").eq("business_id", biz.businessId).not("result", "is", null).order("created_at", { ascending: false }).limit(5),
  ]);
  // Past the month's checks a check takes AI credits. Read on the server, so agents (who can't see the credit lots) are shown it too.
  const creditAdmin = plan.priceChecks !== null && (used ?? 0) >= plan.priceChecks ? createAdminClient() : null;
  const credits = creditAdmin ? await creditBalance(creditAdmin, biz.businessId) : 0;
  const prefillType = property && (PRICING_TYPES as readonly string[]).includes(property.type as string) ? (property.type as string) : "";

  return (
    <>
      {header}
      <PricingAdvisor
        canRun={can(biz.role, "property.update")}
        used={used ?? 0}
        limit={plan.priceChecks}
        credits={credits}
        canSeeBilling={can(biz.role, "billing.view")}
        property={property ? { id: property.id as string, name: property.name as string, priceMinor: Number(property.price_minor) } : null}
        initial={{ location: (property?.location as string | undefined) ?? "", type: prefillType, ...(property ? sizeValues(property) : {}) }}
      />

      {recent?.length ? (
        <section className="mt-10" aria-labelledby="recent-title">
          <IconTitle id="recent-title" icon="chart" size={24} className="text-lg font-extrabold tracking-tight">
            Recent price checks
          </IconTitle>
          <ul className="mt-3 divide-y divide-line rounded-[1.5rem] border border-line bg-white px-5 shadow-[var(--shadow-card)]">
            {recent.map((c) => {
              const input = (c.input ?? {}) as { location?: string; type?: string };
              const report = c.result as PricingReport;
              return (
                <li key={c.id as string} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="font-semibold">{PRICING_TYPE_LABEL[input.type as keyof typeof PRICING_TYPE_LABEL] ?? "Property"}</span>
                    <span className="text-muted"> in {input.location}</span>
                  </span>
                  <span className="text-muted tabular-nums">
                    {report.expectedSale !== undefined ? "Expected to sell for about" : "Market price"}{" "}
                    <span className="font-bold text-ink">{formatPeso(report.expectedSale ?? report.options?.market)}</span> · {timeAgo(c.created_at as string)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </>
  );
}
