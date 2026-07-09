import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { INDUSTRIES, STATES, formatAud } from "@/lib/plans";
import { Search, ChevronDown, X, BellPlus, Check } from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard, ListingCardSkeleton } from "@/components/site/ListingCard";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";
import { useAuth } from "@/hooks/use-auth";

type Sort = "newest" | "price_asc" | "price_desc";
type S = {
  q?: string;
  industry?: string;
  state?: string;
  franchise?: boolean;
  price_min?: number;
  price_max?: number;
  sort?: Sort;
};

const PRICE_STEPS = [
  { label: "$50k", cents: 5_000_000 },
  { label: "$100k", cents: 10_000_000 },
  { label: "$250k", cents: 25_000_000 },
  { label: "$500k", cents: 50_000_000 },
  { label: "$1m", cents: 100_000_000 },
  { label: "$2m", cents: 200_000_000 },
  { label: "$5m", cents: 500_000_000 },
];

export const Route = createFileRoute("/listings/")({
  validateSearch: (s: Record<string, unknown>): S => ({
    q: typeof s.q === "string" ? s.q : undefined,
    industry: typeof s.industry === "string" ? s.industry : undefined,
    state: typeof s.state === "string" ? s.state : undefined,
    franchise: s.franchise === true || s.franchise === "true" ? true : undefined,
    price_min: typeof s.price_min === "number" ? s.price_min : undefined,
    price_max: typeof s.price_max === "number" ? s.price_max : undefined,
    sort: s.sort === "price_asc" || s.sort === "price_desc" ? s.sort : undefined,
  }),
  head: () => {
    const title = "Businesses for sale in Australia — Utopia.Broker";
    const description = "Browse Australian businesses and franchises for sale. Filter by industry, state, price and franchise to find your next opportunity.";
    const url = "https://utopia.broker/listings";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        ...ogLocaleMeta(),
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: [{ rel: "canonical", href: url }, ...hreflangLinks("/listings")],
    };
  },
  component: ListingsPage,
});

function ListingsPage() {
  const search = useSearch({ from: "/listings/" });
  const nav = useNavigate();
  const { user } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(search.q ?? "");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => setSaveState("idle"), [search]);

  useEffect(() => {
    setLoading(true);
    let query = supabase.from("listings").select("*").eq("status", "active");
    if (search.q) {
      const term = search.q.replace(/[,()%]/g, " ").trim();
      if (term) query = query.or(`title.ilike.%${term}%,summary.ilike.%${term}%,description.ilike.%${term}%`);
    }
    if (search.industry) query = query.eq("industry", search.industry);
    if (search.state) query = query.eq("location_state", search.state);
    if (search.franchise) query = query.eq("is_franchise", true);
    if (search.price_min != null) query = query.gte("price_cents", search.price_min);
    if (search.price_max != null) query = query.lte("price_cents", search.price_max);
    if (search.sort === "price_asc") query = query.order("price_cents", { ascending: true, nullsFirst: false });
    else if (search.sort === "price_desc") query = query.order("price_cents", { ascending: false, nullsFirst: false });
    else query = query.order("boosted", { ascending: false }).order("created_at", { ascending: false });
    query.then(
      ({ data }) => { setItems(data ?? []); setLoading(false); },
      () => { setItems([]); setLoading(false); },
    );
  }, [search.q, search.industry, search.state, search.franchise, search.price_min, search.price_max, search.sort]);

  function update(patch: Partial<S>) {
    nav({ to: "/listings", search: { ...search, ...patch } });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    update({ q: q || undefined });
  }

  const chips = useMemo(() => {
    const c: { label: string; clear: Partial<S> }[] = [];
    if (search.q) c.push({ label: `“${search.q}”`, clear: { q: undefined } });
    if (search.industry) c.push({ label: search.industry, clear: { industry: undefined } });
    if (search.state) c.push({ label: search.state, clear: { state: undefined } });
    if (search.franchise) c.push({ label: "Franchise", clear: { franchise: undefined } });
    if (search.price_min != null) c.push({ label: `From ${formatAud(search.price_min)}`, clear: { price_min: undefined } });
    if (search.price_max != null) c.push({ label: `To ${formatAud(search.price_max)}`, clear: { price_max: undefined } });
    return c;
  }, [search]);

  async function saveSearch() {
    if (!user) {
      nav({ to: "/auth", search: { mode: "signin", redirect: location.pathname + location.search } as never });
      return;
    }
    setSaveState("saving");
    const name = [search.q, search.industry, search.state, search.franchise ? "Franchise" : null]
      .filter(Boolean).join(" · ") || "All businesses";
    const { error } = await (supabase as any).from("saved_searches").insert({
      user_id: user.id,
      name,
      q: search.q ?? null,
      industry: search.industry ?? null,
      state: search.state ?? null,
      franchise: search.franchise ?? null,
      price_min: search.price_min ?? null,
      price_max: search.price_max ?? null,
    });
    setSaveState(error ? "error" : "saved");
  }

  const priceFiltering = search.price_min != null || search.price_max != null;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />

      {/* Search bar */}
      <section className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-7xl px-4 py-6">
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_auto] gap-3">
            <div className="relative">
              <Search className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, summary, description…"
                aria-label="Keywords"
                className="w-full h-11 rounded-lg bg-white text-foreground placeholder:text-muted-foreground pl-10 pr-3 outline-none focus:ring-2 focus:ring-brand" />
            </div>
            <SelectBox value={search.industry ?? ""} onChange={(v) => update({ industry: v || undefined })} ariaLabel="Industry">
              <option value="">All industries</option>
              {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
            </SelectBox>
            <SelectBox value={search.state ?? ""} onChange={(v) => update({ state: v || undefined })} ariaLabel="State">
              <option value="">All states</option>
              {STATES.map((s) => <option key={s}>{s}</option>)}
            </SelectBox>
            <button className="h-11 rounded-full bg-brand px-7 font-bold text-brand-foreground shadow-md shadow-brand/20 hover:opacity-90">
              FIND
            </button>
          </form>

          {/* Secondary filters */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <SelectBox small value={search.price_min != null ? String(search.price_min) : ""} onChange={(v) => update({ price_min: v ? Number(v) : undefined })} ariaLabel="Minimum price">
              <option value="">Min price</option>
              {PRICE_STEPS.map((p) => <option key={p.cents} value={p.cents}>{p.label}+</option>)}
            </SelectBox>
            <SelectBox small value={search.price_max != null ? String(search.price_max) : ""} onChange={(v) => update({ price_max: v ? Number(v) : undefined })} ariaLabel="Maximum price">
              <option value="">Max price</option>
              {PRICE_STEPS.map((p) => <option key={p.cents} value={p.cents}>Up to {p.label}</option>)}
            </SelectBox>
            <label className="inline-flex items-center gap-2 rounded-lg bg-white/10 ring-1 ring-white/15 px-3 h-9 cursor-pointer select-none">
              <input type="checkbox" checked={!!search.franchise} onChange={(e) => update({ franchise: e.target.checked || undefined })}
                className="accent-[var(--brand)]" />
              Franchises only
            </label>
            <SelectBox small value={search.sort ?? "newest"} onChange={(v) => update({ sort: v === "newest" ? undefined : (v as Sort) })} ariaLabel="Sort">
              <option value="newest">Newest first</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
            </SelectBox>
            <button type="button" onClick={saveSearch} disabled={saveState === "saving" || saveState === "saved"}
              className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white/10 ring-1 ring-white/15 px-4 h-9 hover:bg-white/15 disabled:opacity-80">
              {saveState === "saved" ? <><Check className="size-4" /> Search saved</> : <><BellPlus className="size-4" /> Save this search</>}
            </button>
          </div>
          {saveState === "error" && (
            <p className="mt-2 text-xs text-red-300">Couldn't save this search right now — please try again shortly.</p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 w-full flex-1">
        <div className="flex flex-wrap items-center gap-3 mb-1">
          <h1 className="text-2xl font-bold">{search.franchise ? "Franchises for sale" : "Businesses for sale"}</h1>
          {!loading && <span className="text-sm text-muted-foreground">{items.length} result{items.length === 1 ? "" : "s"}</span>}
        </div>
        {(chips.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 mt-2 mb-4">
            {chips.map((c) => (
              <button key={c.label} onClick={() => update(c.clear)}
                className="inline-flex items-center gap-1 rounded-full bg-brand/10 text-brand text-xs font-semibold px-3 py-1.5 hover:bg-brand/20">
                {c.label} <X className="size-3" />
              </button>
            ))}
            <Link to="/listings" search={{}} className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4">Clear all</Link>
          </div>
        )}
        {priceFiltering && (
          <p className="text-xs text-muted-foreground mb-4">Price filters hide listings without a published asking price (P.O.A).</p>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-4">
            {Array.from({ length: 6 }).map((_, i) => <ListingCardSkeleton key={i} />)}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground mt-4">
            No listings match your search yet.{" "}
            <button onClick={saveSearch} className="text-brand hover:underline">Save this search</button> and we'll keep an eye out, or{" "}
            <Link to="/sell" className="text-brand hover:underline">list a business</Link> to be one of the first.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-4">
            {items.map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
        )}
      </section>

      <SiteFooter />
    </div>
  );
}

function SelectBox({ value, onChange, children, ariaLabel, small }: {
  value: string; onChange: (v: string) => void; children: React.ReactNode; ariaLabel: string; small?: boolean;
}) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel}
        className={small
          ? "h-9 rounded-lg bg-white/10 ring-1 ring-white/15 text-white px-3 pr-8 appearance-none outline-none focus:ring-2 focus:ring-brand [&>option]:text-foreground"
          : "w-full h-11 rounded-lg bg-white text-foreground px-3 pr-9 appearance-none outline-none focus:ring-2 focus:ring-brand"}>
        {children}
      </select>
      <ChevronDown className={`size-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none ${small ? "text-white/70" : "text-muted-foreground"}`} />
    </div>
  );
}
