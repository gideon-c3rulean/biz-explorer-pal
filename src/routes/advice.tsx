import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/site/PageShell";
import { pageMeta } from "@/lib/seo";
import { formatAud, SINGLE_LISTING_CENTS, withGstCents } from "@/lib/plans";
import { Calculator } from "lucide-react";

// Mirrors the on-page guides — FAQPage answers must match visible content.
const FAQ: { q: string; a: string }[] = [
  { q: "How do I buy a business?", a: "Get clear on your budget, preferred industry and how hands-on you want to be, then shortlist by industry, location and price. Before making an offer, request the seller's information memorandum, the last two to three years of BAS and financial statements, and the lease terms, and look for customer concentration, owner-dependence and add-backs in the earnings." },
  { q: "How do I sell a business?", a: "Invest in preparation: a clean P&L, documented systems and a transferable lease add speed and value. Present real numbers, be upfront about why you're selling, and have figures ready to support the asking price. Private business listings cost A$249 including GST for 180 days. Broker plans start at A$99 per month plus GST. Buyers pay a premium for a business that runs without the owner." },
  { q: "What should be on a due diligence checklist?", a: "At a minimum verify financial statements and tax returns, the lease and any assignment terms, employee entitlements and contracts, supplier and customer agreements, licences and permits, and the condition of plant and equipment included in the sale. Engage an accountant and a solicitor experienced in business sales before signing anything binding." },
  { q: "Should I use a business broker?", a: "A good broker manages appraisal, marketing, buyer qualification and negotiation while keeping the deal confidential. On Utopia.Broker every broker has a branded profile with their live listings, so you can see their track record and industry specialisation before you reach out." },
];

export const Route = createFileRoute("/advice")({
  head: () => ({
    ...pageMeta({
      title: "Buying & selling a business in Australia — Advice & tips",
      description: "Practical guides for buying, valuing and selling a small business in Australia. Due diligence checklists, valuation basics, negotiation and settlement tips.",
      path: "/advice",
    }),
    scripts: [{
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: FAQ.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      }),
    }],
  }),
  component: Advice,
});

function Guide({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-6">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="mt-3 space-y-3 text-foreground/90 leading-relaxed text-[15px]">{children}</div>
    </section>
  );
}

function Advice() {
  const single = formatAud(SINGLE_LISTING_CENTS);
  const singleGst = formatAud(withGstCents(SINGLE_LISTING_CENTS));
  return (
    <PageShell title="Advice & tips" subtitle="Straight-talking guides for buyers and sellers, written for the Australian market." wide>
      <div className="grid lg:grid-cols-2 gap-6">
        <Guide title="How to buy a business">
          <p>Get clear on your budget, preferred industry and how hands-on you want to be, then use our{" "}
            <Link to="/listings" className="text-brand hover:underline">search and filters</Link> to shortlist by industry, location and price.</p>
          <p>Before you make an offer, request the seller's information memorandum, the last two to three years of BAS and financial statements, and the lease terms. Look for customer concentration, owner-dependence and any add-backs in the earnings.</p>
          <p>Not sure what's a fair price? Run the numbers through our{" "}
            <Link to="/valuation" className="text-brand hover:underline">free valuation calculator</Link> first.</p>
        </Guide>

        <Guide title="How to sell a business">
          <p>Most owners under-invest in preparation. A clean P&amp;L, documented systems and a transferable lease can add months of speed and tens of thousands to the final price.</p>
          <p>Present real numbers, be upfront about why you're selling, and have your figures ready to support the asking price. Buyers pay a premium for a business that runs without the owner.</p>
          <p>Advertise your business for <b>A$249 including GST</b> for 180 days, with no sale commission, or choose a broker subscription — see{" "}
            <Link to="/pricing" className="text-brand hover:underline">pricing</Link>. No automatic private-listing renewal.</p>
        </Guide>

        <Guide title="Due diligence checklist">
          <p>At a minimum, verify: financial statements and tax returns, the lease and any assignment terms, employee entitlements and contracts, supplier and customer agreements, licences and permits, and the condition of plant and equipment included in the sale.</p>
          <p>Engage an accountant and a solicitor experienced in business sales before you sign anything binding.</p>
        </Guide>

        <Guide title="Working with a broker">
          <p>A good broker manages appraisal, marketing, buyer qualification and negotiation — and keeps the deal confidential. Browse our{" "}
            <Link to="/brokers" className="text-brand hover:underline">broker directory</Link> to find a specialist in your industry and state.</p>
          <p>On Utopia.Broker every broker has a branded profile with their live listings, so you can see their track record before you reach out.</p>
        </Guide>
      </div>

      <div className="mt-8 rounded-2xl bg-navy text-navy-foreground p-6 md:p-8 flex flex-wrap items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute -top-16 -right-16 size-56 rounded-full bg-brand/25 blur-3xl pointer-events-none" aria-hidden />
        <div className="relative flex items-center gap-4">
          <div className="size-12 rounded-full bg-brand/20 text-brand grid place-items-center shrink-0"><Calculator className="size-6" /></div>
          <div>
            <h2 className="font-semibold text-lg">Value a business in 30 seconds</h2>
            <p className="text-white/75 text-sm mt-0.5">Free calculator based on real Australian earnings multiples.</p>
          </div>
        </div>
        <Link to="/valuation" className="relative inline-flex items-center rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-brand-foreground hover:opacity-90">
          Open the calculator
        </Link>
      </div>
    </PageShell>
  );
}
