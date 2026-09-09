import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Sparkles, BarChart3, FileText, Target, Send, Copy, Check, Loader2 } from "lucide-react";
import { generateDealAsset, findBuyers, launchOutreach, type AssetKind } from "@/lib/deal-desk.functions";
import { formatListingPrice } from "@/lib/geo";

export const Route = createFileRoute("/deal-desk")({
  head: () => ({
    meta: [
      { title: "AI Deal Desk — Utopia.Broker" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: DealDesk,
});

type Listing = {
  id: string;
  title: string;
  industry: string;
  country: string;
  status: string;
  price_cents: number | null;
  price_label: string | null;
};

type Asset = {
  id: string;
  kind: string;
  title: string | null;
  content: string;
  created_at: string;
};

type Match = {
  criteria_id: string;
  buyer_user_id: string;
  label: string;
  buyer_type: string;
  industries: string[];
  countries: string[];
  min_price_cents: number | null;
  max_price_cents: number | null;
  notes: string | null;
  score: number;
};

const ACTIONS: { kind: AssetKind; label: string; icon: typeof Sparkles; hint: string }[] = [
  { kind: "listing_copy", label: "Generate listing", icon: Sparkles, hint: "Headline, summary and full description" },
  { kind: "financials", label: "Analyse financials", icon: BarChart3, hint: "Normalised P&L, EBITDA/SDE, valuation range" },
  { kind: "teaser", label: "Generate teaser", icon: FileText, hint: "Anonymous one-pager for buyers" },
  { kind: "im", label: "Generate IM", icon: FileText, hint: "Full information memorandum" },
  { kind: "outreach", label: "Draft outreach", icon: Send, hint: "Buyer emails, LinkedIn and social copy" },
];

function DealDesk() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const generate = useServerFn(generateDealAsset);
  const match = useServerFn(findBuyers);
  const send = useServerFn(launchOutreach);

  const [listings, setListings] = useState<Listing[]>([]);
  const [listingId, setListingId] = useState<string>("");
  const [assets, setAssets] = useState<Asset[]>([]);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sentMsg, setSentMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: "/deal-desk" } });
  }, [loading, user, nav]);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("listings")
      .select("id, title, industry, country, status, price_cents, price_label")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        const rows = (data ?? []) as Listing[];
        setListings(rows);
        setListingId((cur) => cur || rows[0]?.id || "");
      });
  }, [user?.id]);

  useEffect(() => {
    if (!listingId) return;
    setMatches(null);
    setSelected({});
    setSentMsg(null);
    (supabase as any)
      .from("deal_assets")
      .select("id, kind, title, content, created_at")
      .eq("listing_id", listingId)
      .order("created_at", { ascending: false })
      .then(({ data }: { data: Asset[] | null }) => setAssets(data ?? []));
  }, [listingId]);

  const listing = useMemo(() => listings.find((l) => l.id === listingId) ?? null, [listings, listingId]);

  async function run(kind: AssetKind) {
    if (!listingId) return;
    setErr(null);
    setBusy(kind);
    try {
      const asset = (await generate({ data: { listingId, kind, extra } })) as Asset;
      setAssets((a) => [asset, ...a]);
      if (kind === "outreach" && !subject) {
        setSubject(`Acquisition opportunity — ${listing?.industry ?? "business"}`);
        setBody(asset.content);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function runMatch() {
    if (!listingId) return;
    setErr(null);
    setBusy("match");
    try {
      const rows = (await match({ data: { listingId } })) as Match[];
      setMatches(rows);
      setSelected(Object.fromEntries(rows.map((r) => [r.criteria_id, true])));
      if (rows.length) {
        if (!subject.trim()) setSubject(`Acquisition opportunity — ${listing?.industry ?? "business"}`);
        if (!body.trim()) {
          const source =
            assets.find((a) => a.kind === "outreach") ??
            assets.find((a) => a.kind === "teaser") ??
            assets.find((a) => a.kind === "listing_copy");
          setBody(
            source
              ? source.content
              : [
                  "Hello,",
                  "",
                  `We're advising on the sale of a ${listing?.industry ?? "business"}${listing?.location_city ? ` in ${listing.location_city}` : ""} that matches your acquisition criteria.`,
                  "",
                  "Reply and we'll send the anonymous teaser and, on NDA, the full information memorandum.",
                ].join("\n"),
          );
        }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function runOutreach() {
    const criteriaIds = Object.entries(selected).filter(([, v]) => v).map(([k]) => k);
    setErr(null);
    setSentMsg(null);
    setBusy("send");
    try {
      const res = (await send({ data: { listingId, subject, body, criteriaIds } })) as { sent: number };
      setSentMsg(`Sent to ${res.sent} matched ${res.sent === 1 ? "buyer" : "buyers"}.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  function copy(a: Asset) {
    navigator.clipboard.writeText(a.content);
    setCopied(a.id);
    setTimeout(() => setCopied(null), 1500);
  }

  const selectedCount = Object.values(selected).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-12">
        <span className="micro-label text-[color:var(--brand)]">Deal Desk</span>
        <h1 className="mt-3 text-3xl md:text-4xl font-medium tracking-tight">From financials to qualified buyers</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground text-[15px]">
          Pick a deal, let the AI build the listing, financials and information memorandum, then match and contact buyers.
        </p>

        {!listings.length ? (
          <div className="mt-10 border border-border bg-card p-8 text-center">
            <p className="text-muted-foreground">You have no listings yet.</p>
            <Link to="/sell" className="mt-4 inline-flex h-11 items-center bg-foreground px-6 text-sm font-medium text-background">
              Add your first deal
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-8 border border-border bg-card p-5">
              <label className="micro-label" htmlFor="deal-select">Deal</label>
              <select
                id="deal-select"
                value={listingId}
                onChange={(e) => setListingId(e.target.value)}
                className="mt-2 w-full h-12 border border-border bg-background px-3 text-[15px] outline-none"
              >
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title} — {l.industry} · {l.status}
                  </option>
                ))}
              </select>
              {listing && (
                <p className="mt-3 text-sm text-muted-foreground">
                  Asking {listing.price_label ?? formatListingPrice(listing.price_cents ?? 0, listing.country)} · {listing.country}
                </p>
              )}
              <label className="micro-label mt-5 block" htmlFor="extra">Financials / notes to feed the AI (optional)</label>
              <Textarea
                id="extra"
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                rows={5}
                placeholder="Paste P&L lines, add-backs, owner salary, revenue by year, customer concentration…"
                className="mt-2"
              />
            </div>

            {err && <p className="mt-4 border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{err}</p>}

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ACTIONS.map((a) => (
                <button
                  key={a.kind}
                  onClick={() => run(a.kind)}
                  disabled={busy !== null}
                  className="text-left border border-border bg-card p-5 hover:border-foreground/40 transition disabled:opacity-50"
                >
                  <span className="flex items-center gap-2 text-[15px] font-medium">
                    {busy === a.kind ? <Loader2 className="size-4 animate-spin" /> : <a.icon className="size-4 text-[color:var(--brand)]" />}
                    {a.label}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">{a.hint}</span>
                </button>
              ))}
              <button
                onClick={runMatch}
                disabled={busy !== null}
                className="text-left border border-border bg-card p-5 hover:border-foreground/40 transition disabled:opacity-50"
              >
                <span className="flex items-center gap-2 text-[15px] font-medium">
                  {busy === "match" ? <Loader2 className="size-4 animate-spin" /> : <Target className="size-4 text-[color:var(--brand)]" />}
                  Find buyers
                </span>
                <span className="mt-1 block text-sm text-muted-foreground">Score this deal against buyer criteria</span>
              </button>
            </div>

            {matches && (
              <section className="mt-10 border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                  <h2 className="text-lg font-medium">{matches.length} qualified buyer {matches.length === 1 ? "match" : "matches"}</h2>
                  <span className="text-sm text-muted-foreground">{selectedCount} selected</span>
                </div>
                {matches.length === 0 ? (
                  <p className="px-5 py-8 text-sm text-muted-foreground">
                    No buyer criteria match this deal yet. Buyers can register what they're looking for on the{" "}
                    <Link to="/buyer-profile" className="underline">buyer profile</Link> page.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {matches.map((m) => (
                      <li key={m.criteria_id} className="flex items-start gap-4 px-5 py-4">
                        <input
                          type="checkbox"
                          className="mt-1.5"
                          checked={!!selected[m.criteria_id]}
                          onChange={(e) => setSelected((s) => ({ ...s, [m.criteria_id]: e.target.checked }))}
                          aria-label={`Select ${m.label}`}
                        />
                        <div className="flex-1">
                          <p className="font-medium">{m.label}</p>
                          <p className="text-sm text-muted-foreground capitalize">
                            {m.buyer_type.replace("_", " ")}
                            {m.industries?.length ? ` · ${m.industries.join(", ")}` : ""}
                            {m.countries?.length ? ` · ${m.countries.join(", ")}` : ""}
                          </p>
                          {m.notes && <p className="mt-1 text-sm text-muted-foreground">{m.notes}</p>}
                        </div>
                        <span className="text-lg font-medium tabular-nums">{Math.min(m.score, 100)}%</span>
                      </li>
                    ))}
                  </ul>
                )}
                {matches.length > 0 && (
                  <div className="border-t border-border p-5 space-y-3">
                    <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject line" />
                    <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={7} placeholder="Your message to matched buyers — use ‘Draft outreach’ above to generate one." />
                    <div className="flex items-center gap-3">
                      <Button onClick={runOutreach} disabled={busy !== null || !selectedCount}>
                        {busy === "send" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                        Send to {selectedCount} {selectedCount === 1 ? "buyer" : "buyers"}
                      </Button>
                      {sentMsg && <span className="text-sm text-[color:var(--brand)]">{sentMsg}</span>}
                    </div>
                  </div>
                )}
              </section>
            )}

            <section className="mt-10">
              <h2 className="text-lg font-medium">Deal assets</h2>
              {!assets.length ? (
                <p className="mt-3 text-sm text-muted-foreground">Nothing generated for this deal yet.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {assets.map((a) => (
                    <article key={a.id} className="border border-border bg-card">
                      <header className="flex items-center justify-between border-b border-border px-5 py-3">
                        <div>
                          <p className="font-medium">{a.title ?? a.kind}</p>
                          <p className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString()}</p>
                        </div>
                        <button onClick={() => copy(a)} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                          {copied === a.id ? <Check className="size-4" /> : <Copy className="size-4" />}
                          {copied === a.id ? "Copied" : "Copy"}
                        </button>
                      </header>
                      <pre className="whitespace-pre-wrap px-5 py-4 text-[14px] leading-relaxed font-sans">{a.content}</pre>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
