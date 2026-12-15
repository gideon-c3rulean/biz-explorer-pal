import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { InstantValuation } from "@/components/site/InstantValuation";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/valuation")({
  head: () =>
    pageMeta({
      title: "Free indicative business valuation — Utopia.Broker",
      description:
        "Estimate an indicative earnings-multiple range from revenue, earnings and a few trading factors. It is not a formal valuation or financial advice, and it works in any currency you enter.",
      path: "/valuation",
    }),
  component: ValuationPage,
});

function ValuationPage() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />
      <main className="flex-1">
        <InstantValuation />
      </main>
      <SiteFooter />
    </div>
  );
}
