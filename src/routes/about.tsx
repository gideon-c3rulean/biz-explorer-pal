import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell, Prose } from "@/components/site/PageShell";
import { pageMeta } from "@/lib/seo";
import { Calculator, Users, LineChart, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/about")({
  head: () => pageMeta({
    title: "About Utopia.Broker — the workspace for business brokers",
    description: "Utopia.Broker gives brokers, M&A advisers and franchise networks one place to present listings, manage buyers and prepare deal packs.",
    path: "/about",
  }),
  component: About,
});

const VALUES = [
  { icon: Calculator, title: "Tools, not just tolls", body: "A free valuation calculator, saved searches and buyer alerts come standard. We'd rather earn your trade than charge you to read a noticeboard." },
  { icon: Users, title: "Brokers are partners", body: "Every broker gets a free branded profile and a real pipeline. Your listings drive traffic to your brand, not away from it." },
  { icon: LineChart, title: "Reporting that means something", body: "Live views, enquiry conversion and exportable leads on every listing — the numbers a vendor actually asks for." },
  { icon: ShieldCheck, title: "Calm and trustworthy", body: "No dark patterns, no endless upsells. Clear pricing, with taxes shown at checkout, and data you can export or delete any time." },
];

function About() {
  return (
    <PageShell title="A better workspace for business brokers, worldwide." wide>
      <Prose>
        <p className="text-lg">
          Utopia.Broker gives brokers, M&A advisers and franchise networks one place to present listings, manage buyers and prepare deal packs. We support markets in Australia, New Zealand, the US, UK, Canada, Ireland, Singapore, South Africa and Indonesia.
        </p>
        <p>
          Most business-for-sale marketplaces are glorified classifieds: a photo, a price, an invoice. We built
          Utopia.Broker on a simple idea — a marketplace should give buyers and sellers real tools, and give brokers
          a reason to be here beyond the listing fee.
        </p>
      </Prose>

      <div className="grid sm:grid-cols-2 gap-5 mt-10">
        {VALUES.map((v) => (
          <div key={v.title} className="rounded-2xl border border-border bg-card p-5">
            <div className="size-11 rounded-full bg-brand/10 text-brand grid place-items-center mb-3">
              <v.icon className="size-5" />
            </div>
            <h2 className="font-bold text-lg">{v.title}</h2>
            <p className="text-sm text-muted-foreground mt-1">{v.body}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 rounded-2xl bg-muted/50 border border-border p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-lg">Ready to get started?</h2>
          <p className="text-sm text-muted-foreground mt-0.5">Try the interactive demo or create a free broker account.</p>
        </div>
        <div className="flex gap-3">
          <Link to="/demo" className="inline-flex items-center rounded-full border border-foreground/15 bg-white px-5 py-2.5 text-sm font-semibold hover:border-brand hover:text-brand transition">Try the demo</Link>
          <Link to="/auth" search={{ mode: "signup", account: "broker", redirect: "/onboarding" }} className="inline-flex items-center rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground hover:opacity-90">Join for free</Link>
        </div>
      </div>
      {/* TODO(owner): confirm whether a Utopia Capital link may appear here. It is omitted until then. */}
      <aside className="mt-12 border-t border-border pt-6 text-sm text-muted-foreground">
        <p className="text-xs uppercase tracking-[0.16em]">Other Utopia products</p>
        <a href="https://utopiavalue.co/" target="_blank" rel="noopener" className="mt-2 inline-block text-foreground hover:underline">Utopia Value — free business valuation calculator</a>
      </aside>
    </PageShell>
  );
}
