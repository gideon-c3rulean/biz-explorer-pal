import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { INDUSTRIES, STATES, formatAud } from "@/lib/plans";
import { Search, MapPin, Building2 } from "lucide-react";

type S = { q?: string; industry?: string; state?: string; franchise?: boolean };

export const Route = createFileRoute("/listings/")({
  validateSearch: (s: Record<string, unknown>): S => ({
    q: typeof s.q === "string" ? s.q : undefined,
    industry: typeof s.industry === "string" ? s.industry : undefined,
    state: typeof s.state === "string" ? s.state : undefined,
    franchise: s.franchise === true || s.franchise === "true" ? true : undefined,
  }),
  component: ListingsPage,
});

function ListingsPage() {
  const search = useSearch({ from: "/listings/" });
  const nav = useNavigate();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(search.q ?? "");
  const [industry, setIndustry] = useState(search.industry ?? "");
  const [state, setState] = useState(search.state ?? "");

  useEffect(() => {
    setLoading(true);
    let query = supabase.from("listings").select("*").eq("status", "active").order("boosted", { ascending: false }).order("created_at", { ascending: false });
    if (search.q) query = query.ilike("title", `%${search.q}%`);
    if (search.industry) query = query.eq("industry", search.industry);
    if (search.state) query = query.eq("location_state", search.state);
    if (search.franchise) query = query.eq("is_franchise", true);
    query.then(({ data }) => { setItems(data ?? []); setLoading(false); });
  }, [search.q, search.industry, search.state, search.franchise]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    nav({
      to: "/listings",
      search: {
        q: q || undefined,
        industry: industry || undefined,
        state: state || undefined,
        franchise: search.franchise,
      },
    });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 h-14 flex items-center justify-between">
          <Link to="/" className="font-bold text-navy">Utopia<span className="text-brand">.Broker</span></Link>
          <div className="flex items-center gap-3 text-sm">
            <Link to="/pricing" className="hover:underline">Pricing</Link>
            <Link to="/auth" search={{ mode: "signin" }} className="text-brand hover:underline">Sign in</Link>
          </div>
        </div>
      </header>

      <section className="bg-navy text-navy-foreground">
        <form onSubmit={submit} className="mx-auto max-w-6xl px-4 py-6 grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_auto] gap-3 items-end">
          <div>
            <label className="text-xs font-semibold">Keyword</label>
            <div className="relative mt-1">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. cafe, agency" className="w-full h-11 rounded-lg px-3 pr-9 text-foreground bg-white outline-none" />
              <Search className="size-4 absolute right-3 top-3.5 text-muted-foreground" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold">Industry</label>
            <select value={industry} onChange={(e) => setIndustry(e.target.value)} className="mt-1 w-full h-11 rounded-lg px-3 text-foreground bg-white">
              <option value="">All industries</option>
              {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold">State</label>
            <select value={state} onChange={(e) => setState(e.target.value)} className="mt-1 w-full h-11 rounded-lg px-3 text-foreground bg-white">
              <option value="">All states</option>
              {STATES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <button className="h-11 rounded-full bg-brand px-7 font-bold text-brand-foreground shadow-md shadow-brand/20">FIND</button>
        </form>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8">
        <h1 className="text-2xl font-bold mb-1">{search.franchise ? "Franchises for sale" : "Businesses for sale"}</h1>
        <p className="text-sm text-muted-foreground mb-6">
          {loading ? "Searching…" : `${items.length} result${items.length === 1 ? "" : "s"}`}
          {(search.q || search.industry || search.state || search.franchise) && (
            <> · <Link to="/listings" search={{}} className="text-brand hover:underline">Clear filters</Link></>
          )}
        </p>

        {items.length === 0 && !loading ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            No listings match your search yet. <Link to="/sell" className="text-brand hover:underline">List a business</Link> to be one of the first.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((l) => (
              <Link key={l.id} to="/listings/$slug" params={{ slug: l.slug }} className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card card-lift">
                {l.image_url ? (
                  <div className="relative aspect-[16/10] overflow-hidden bg-muted rounded-t-2xl">
                    <img src={l.image_url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover group-hover:scale-[1.03] transition duration-500" />
                    {l.boosted && <span className="absolute top-2 left-2 text-[10px] uppercase tracking-wider bg-brand text-brand-foreground px-2 py-1 rounded-full font-semibold shadow-sm">Boosted</span>}
                    {l.is_franchise && <span className="absolute top-2 right-2 text-[10px] uppercase tracking-wider bg-white/90 text-foreground px-2 py-1 rounded-full font-semibold shadow-sm">Franchise</span>}
                  </div>
                ) : (
                  <div className="aspect-[16/10] warm-gradient rounded-t-2xl grid place-items-center text-xs text-muted-foreground">
                    <div className="text-center">
                      <div className="size-10 rounded-full bg-white/60 grid place-items-center mx-auto mb-2">
                        <Building2 className="size-5 text-foreground/60" />
                      </div>
                      No image
                    </div>
                  </div>
                )}
                <div className="p-4 flex flex-col flex-1">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <MapPin className="size-3" />{[l.location_city, l.location_state].filter(Boolean).join(" · ") || "Australia"}
                  </div>
                  <h3 className="mt-1 font-semibold text-[15px] leading-snug group-hover:text-brand line-clamp-2">{l.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground line-clamp-2 flex-1">{l.summary}</p>
                  <div className="mt-3 pt-3 border-t border-border flex items-center justify-between">
                    <span className="font-semibold">{l.price_label || (l.price_cents ? formatAud(l.price_cents) : "P.O.A")}</span>
                    <span className="text-xs text-brand opacity-0 group-hover:opacity-100 transition">View ›</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
