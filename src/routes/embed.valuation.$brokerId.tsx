import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INDUSTRIES } from "@/lib/plans";
import { INDICATIVE_VALUATION_NOTICE } from "@/lib/indicative-valuation";
import { saveSellerLead, valuationWidgetStatus } from "@/lib/broker-products.functions";

export const Route = createFileRoute("/embed/valuation/$brokerId")({
  head: () => ({ meta: [{ title: "Indicative business value" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: Widget,
});

function Widget() {
  const { brokerId } = Route.useParams();
  const status = useServerFn(valuationWidgetStatus);
  const save = useServerFn(saveSellerLead);
  const [firm, setFirm] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [profit, setProfit] = useState("");
  const [years, setYears] = useState("5");
  const [independence, setIndependence] = useState("40");
  const [growth, setGrowth] = useState<"declining" | "stable" | "growing">("stable");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [range, setRange] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void status({ data: { brokerId } }).then((result) => {
      setFirm(result.firmName);
      setClosed(!result.active);
    }).catch(() => setClosed(true));
  }, [brokerId, status]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await save({ data: { brokerId, name, email, industry, profit: Number(profit), years: Number(years), independence: Number(independence), growth } });
      setRange(`${money(result.low)} – ${money(result.high)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The range could not be prepared.");
    } finally {
      setBusy(false);
    }
  }

  if (closed) return <main className="p-6 text-sm">This valuation form is not available.</main>;

  return (
    <main className="mx-auto max-w-lg p-5">
      <p className="text-sm text-muted-foreground">{firm ?? "Brokerage"}</p>
      <h1 className="mt-2 text-2xl font-medium">What might the business be worth?</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{INDICATIVE_VALUATION_NOTICE}</p>
      {range ? (
        <p className="mt-6 text-xl font-medium">Indicative range: {range}</p>
      ) : (
        <form onSubmit={submit} className="mt-5 grid gap-3">
          <Input required aria-label="Your name" placeholder="Your name" value={name} onChange={(event) => setName(event.target.value)} />
          <Input required type="email" aria-label="Email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <select aria-label="Industry" className="h-10 rounded-md border border-input bg-background px-3" value={industry} onChange={(event) => setIndustry(event.target.value)}>{INDUSTRIES.map((item) => <option key={item}>{item}</option>)}</select>
          <Input required inputMode="decimal" aria-label="Annual profit" placeholder="Annual profit" value={profit} onChange={(event) => setProfit(event.target.value)} />
          <Input aria-label="Years trading" placeholder="Years trading" value={years} onChange={(event) => setYears(event.target.value)} />
          <label className="text-sm text-muted-foreground">How independent is the business from the owner? {independence}
            <input className="mt-1 block w-full" type="range" min={0} max={100} value={independence} onChange={(event) => setIndependence(event.target.value)} />
          </label>
          <select aria-label="Recent trading" className="h-10 rounded-md border border-input bg-background px-3" value={growth} onChange={(event) => setGrowth(event.target.value as typeof growth)}>
            <option value="declining">Declining</option>
            <option value="stable">Stable</option>
            <option value="growing">Growing</option>
          </select>
          <Button type="submit" disabled={busy} className="bg-brand text-brand-foreground hover:bg-brand/90">{busy ? "Preparing the range…" : "See the indicative range"}</Button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    </main>
  );
}

function money(amount: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 }).format(amount);
}
