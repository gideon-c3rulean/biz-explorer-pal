import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({
  head: () => {
    const title = "About Utopia.Broker — Australia's business marketplace";
    const description = "Utopia.Broker is Australia's marketplace for buying and selling businesses. Learn how we connect buyers, private sellers and brokers with a fair, transparent platform.";
    const url = "https://utopia.broker/about";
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
  component: About,
});

function About() {
  return (
    <Shell title="About Utopia.Broker">
      <p>Utopia.Broker connects private sellers, brokers and franchise networks with buyers across Australia.</p>
      <p>We exist to make business transactions transparent, fast and fair — from cafés in Newtown to logistics operators in Perth.</p>
      <p>Built in Australia, with calm Nordic-inspired design and no nonsense.</p>
    </Shell>
  );
}

export function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 h-14 flex items-center justify-between">
          <Link to="/" className="font-bold text-navy">Utopia<span className="text-brand">.Broker</span></Link>
          <Link to="/listings" className="text-sm text-brand hover:underline">Browse listings</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-3xl font-bold mb-6">{title}</h1>
        <div className="space-y-4 text-foreground/90 leading-relaxed">{children}</div>
      </main>
    </div>
  );
}
