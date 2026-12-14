import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { useAuth } from "@/hooks/use-auth";
import { listSellerLeads, loadBrokerEntitlements } from "@/lib/broker-products.functions";
import { INDICATIVE_VALUATION_NOTICE } from "@/lib/indicative-valuation";

export const Route = createFileRoute("/broker-tools")({
  head: () => ({ meta: [{ title: "Broker tools — Utopia.Broker" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: BrokerTools,
});

function BrokerTools() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const entitlements = useServerFn(loadBrokerEntitlements);
  const leadsFn = useServerFn(listSellerLeads);
  const [addons, setAddons] = useState<string[]>([]);
  const [planActive, setPlanActive] = useState(false);
  const [leads, setLeads] = useState<Array<{ id: string; name: string; email: string; industry: string; range_low: number; range_high: number }>>([]);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: "/broker-tools" } });
  }, [loading, user, nav]);

  useEffect(() => {
    setOrigin(window.location.origin);
    void entitlements().then((result) => {
      setAddons(result.addons ?? []);
      setPlanActive(Boolean(result.planActive));
    });
    void leadsFn().then(setLeads).catch(() => setLeads([]));
  }, [entitlements, leadsFn, user?.id]);

  const widget = addons.includes("valuation_widget_monthly") && planActive;
  const snippet = user ? `<iframe src="${origin}/embed/valuation/${user.id}" title="Indicative business value" style="width:100%;max-width:32rem;height:40rem;border:0"></iframe>` : "";

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 py-12">
        <p className="text-sm text-muted-foreground">Broker tools</p>
        <h1 className="mt-2 text-3xl font-medium">Add-ons on your account</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">Document rooms are managed on each listing. Seller leads from the valuation embed appear here. An add-on works only while Solo, Growth or Scale is still active.</p>
        {!planActive && <p className="mt-4 border border-border p-4 text-sm">No active broker plan was found. <Link to="/pricing" className="underline">Compare plans</Link></p>}
        <section className="mt-8 border-t border-border pt-6">
          <h2 className="text-xl font-medium">Valuation widget</h2>
          {widget ? (
            <>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{INDICATIVE_VALUATION_NOTICE}</p>
              <label className="mt-4 block text-sm font-medium" htmlFor="embed-code">Embed code</label>
              <textarea id="embed-code" readOnly className="mt-2 w-full border border-border bg-card p-3 text-sm" rows={4} value={snippet} />
              <ul className="mt-4 space-y-3 text-sm">
                {leads.length === 0 && <li className="text-muted-foreground">No seller leads yet.</li>}
                {leads.map((lead: { id: string; name: string; email: string; industry: string; range_low: number; range_high: number }) => (
                  <li key={lead.id} className="border-t border-border py-3">
                    <p className="font-medium">{lead.name} · {lead.email}</p>
                    <p className="text-muted-foreground">{lead.industry} · indicative {money(lead.range_low)}–{money(lead.range_high)}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">The widget is not active. <Link to="/pricing" className="underline">See the Valuation widget</Link></p>
          )}
        </section>
        <section className="mt-8 border-t border-border pt-6">
          <h2 className="text-xl font-medium">Data room</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{addons.includes("data_room_monthly") && planActive ? "Open one of your listings to upload documents and read the view log." : "The data room add-on is not active."} <Link to="/dashboard" className="underline">Go to your listings</Link></p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function money(cents: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 }).format(cents / 100);
}
