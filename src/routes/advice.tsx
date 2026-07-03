import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "./about";

export const Route = createFileRoute("/advice")({
  head: () => {
    const title = "Buying & selling a business in Australia — Advice & tips";
    const description = "Practical guides for buying, valuing and selling a small business in Australia. Due diligence checklists, valuation basics, negotiation and settlement tips.";
    const url = "https://utopia.broker/advice";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: () => (
    <Shell title="Advice & tips">
      <h2 className="text-xl font-bold">Buying a business</h2>
      <p>Start by getting clear on your budget, preferred industry and how hands-on you want to be. Use our <Link to="/listings" className="text-brand hover:underline">search</Link> to filter by industry, location and price.</p>
      <p>Once shortlisted, request the seller's information memorandum, recent BAS statements and lease details before making an offer.</p>
      <h2 className="text-xl font-bold mt-6">Selling a business</h2>
      <p>Most owners under-value preparation. A clean P&L, documented systems and a transferable lease can add months of speed and tens of thousands to the sale price.</p>
      <p><Link to="/sell" className="text-brand hover:underline">List your business</Link> from $220 ex-GST. Boosted placements double your reach.</p>
    </Shell>
  ),
});
