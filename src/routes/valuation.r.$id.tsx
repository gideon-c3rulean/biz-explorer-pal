import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { ValuationOutcome } from "@/components/site/ValuationOutcome";
import { getSharedValuation } from "@/lib/valuation-lead.functions";
import { formatValuationMoney } from "@/lib/valuation-lead";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/valuation/r/$id")({
  loader: async ({ params }) => {
    if (!z.string().uuid().safeParse(params.id).success) throw notFound();
    const result = await getSharedValuation({ data: { id: params.id } });
    if (!result) throw notFound();
    return result;
  },
  head: ({ loaderData }) => {
    const title = "Indicative business value range — Utopia.Broker";
    const description = loaderData
      ? `${formatValuationMoney(loaderData.valueLow, loaderData.currency)}–${formatValuationMoney(loaderData.valueHigh, loaderData.currency)} at ${loaderData.multipleLow.toFixed(1)}×–${loaderData.multipleHigh.toFixed(1)}× earnings. Indicative only. Not a formal valuation or financial advice.`
      : "An indicative business value range. Not a formal valuation or financial advice.";
    const head = pageMeta({
      title,
      description,
      path: loaderData ? `/valuation/r/${loaderData.id}` : "/valuation",
    });
    return {
      ...head,
      meta: [...head.meta, { name: "robots", content: "noindex,nofollow" }],
    };
  },
  component: SharedValuationPage,
  notFoundComponent: SharedValuationMissing,
});

function SharedValuationPage() {
  const result = Route.useLoaderData();
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8">
        <p className="text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">
          Indicative range
        </p>
        <div className="mt-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
          <ValuationOutcome result={result} country="" />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function SharedValuationMissing() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-xl px-4 py-16">
        <h1 className="text-2xl font-semibold">This indicative range is not available</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          The link may be incomplete. You can start a new indicative valuation. It is not a formal
          valuation or financial advice.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
