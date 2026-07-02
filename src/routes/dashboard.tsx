import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { formatAud } from "@/lib/plans";

type Search = { session_id?: string; checkout?: string };

export const Route = createFileRoute("/dashboard")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    session_id: typeof s.session_id === "string" ? s.session_id : undefined,
    checkout: typeof s.checkout === "string" ? s.checkout : undefined,
  }),
  component: Dashboard,
});

function Dashboard() {
  const { user, profile, loading, signOut } = useAuth();
  const { session_id } = useSearch({ from: "/dashboard" });
  const nav = useNavigate();
  const [credits, setCredits] = useState<{ standard: number; boosted: number }>({ standard: 0, boosted: 0 });
  const [listings, setListings] = useState<any[]>([]);
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [saved, setSaved] = useState<any[]>([]);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<"listings" | "enquiries" | "saved">("listings");

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: "/dashboard" } });
  }, [loading, user, nav]);

  useEffect(() => {
    if (!user) return;
    refresh();
  }, [user?.id]);

  useEffect(() => {
    if (!user || !session_id) return;
    (async () => {
      setVerifyMsg("Confirming payment…");
      const { data, error } = await supabase.functions.invoke("stripe-verify", { body: { session_id } });
      if (error) { setVerifyMsg(`Could not verify payment: ${error.message}`); return; }
      if (data?.ok) { setVerifyMsg("Payment confirmed — credits added to your account."); refresh(); }
      else setVerifyMsg("Payment not yet completed.");
    })();
  }, [session_id, user?.id]);

  async function refresh() {
    const [{ data: c }, { data: l }, { data: s }] = await Promise.all([
      supabase.from("ad_credits").select("*").eq("user_id", user!.id).maybeSingle(),
      supabase.from("listings").select("*").eq("owner_id", user!.id).order("created_at", { ascending: false }),
      supabase.from("saved_listings").select("listing_id, created_at, listings(*)").eq("user_id", user!.id).order("created_at", { ascending: false }),
    ]);
    setCredits({ standard: c?.standard_remaining ?? 0, boosted: c?.boosted_remaining ?? 0 });
    setListings(l ?? []);
    setSaved(s ?? []);

    const ids = (l ?? []).map((x) => x.id);
    if (ids.length) {
      const { data: e } = await supabase.from("enquiries").select("*").in("listing_id", ids).order("created_at", { ascending: false });
      setEnquiries(e ?? []);
    } else setEnquiries([]);
  }

  async function toggleStatus(l: any) {
    const next: "active" | "draft" = l.status === "active" ? "draft" : "active";
    await supabase.from("listings").update({ status: next }).eq("id", l.id);
    refresh();
  }
  async function deleteListing(l: any) {
    if (!confirm(`Delete "${l.title}"? This cannot be undone.`)) return;
    await supabase.from("listings").delete().eq("id", l.id);
    refresh();
  }
  async function toggleBoost(l: any) {
    if (!l.boosted && credits.boosted < 1) { alert("No boosted credits available."); return; }
    await supabase.from("listings").update({ boosted: !l.boosted }).eq("id", l.id);
    refresh();
  }
  async function unsave(listingId: string) {
    await supabase.from("saved_listings").delete().eq("user_id", user!.id).eq("listing_id", listingId);
    refresh();
  }
  async function setEnquiryStatus(id: string, status: "new" | "read" | "replied" | "archived") {
    await supabase.from("enquiries").update({ status }).eq("id", id);
    refresh();
  }


  if (loading || !user) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;

  const accountLabel = { buyer: "Buyer", private_seller: "Private seller", broker: "Broker" }[profile?.account_type ?? "buyer"];

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 h-14 flex items-center justify-between">
          <Link to="/" className="font-bold text-navy">Utopia<span className="text-brand">.Broker</span></Link>
          <div className="flex items-center gap-3 text-sm">
            <Link to="/listings" className="hover:underline">Browse</Link>
            <Link to="/pricing" className="hover:underline">Pricing</Link>
            <button onClick={() => signOut()} className="text-brand hover:underline">Sign out</button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Welcome{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}</h1>
            <p className="text-sm text-muted-foreground">{accountLabel} · {user.email}</p>
          </div>
          <div className="flex gap-2">
            <Button asChild className="bg-brand hover:bg-brand/90 text-brand-foreground"><Link to="/sell">+ Post a listing</Link></Button>
            <Button asChild variant="outline"><Link to="/pricing">Buy credits</Link></Button>
          </div>
        </div>

        {verifyMsg && <div className="mt-4 rounded-xl border border-brand/30 bg-brand/5 text-sm p-3">{verifyMsg}</div>}

        <div className="grid sm:grid-cols-3 gap-4 mt-6">
          <Stat label="Standard credits" value={user.email?.toLowerCase().endsWith("@utopiacapfin.com") ? "∞" : credits.standard} />
          <Stat label="Boosted credits" value={user.email?.toLowerCase().endsWith("@utopiacapfin.com") ? "∞" : credits.boosted} />
          <Stat label="Active listings" value={listings.filter((l) => l.status === "active").length} />
        </div>

        <div className="mt-8 border-b border-border flex gap-6 text-sm">
          {([
            ["listings", `Your listings (${listings.length})`],
            ["enquiries", `Enquiries (${enquiries.length}${enquiries.filter((e) => e.status === "new").length ? ` · ${enquiries.filter((e) => e.status === "new").length} new` : ""})`],
            ["saved", `Saved (${saved.length})`],
          ] as const).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`pb-3 -mb-px border-b-2 font-semibold ${tab === k ? "border-brand text-brand" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              {label}
            </button>
          ))}
        </div>

        {tab === "listings" && (
          <section className="mt-5">
            {listings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                No listings yet. <Link to="/sell" className="text-brand hover:underline">Post your first listing</Link>.
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-card divide-y">
                {listings.map((l) => (
                  <div key={l.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <Link to="/listings/$slug" params={{ slug: l.slug }} className="font-semibold hover:text-brand truncate block">{l.title}</Link>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {l.industry} · {l.location_city || l.location_state || "Australia"} · {l.price_label || (l.price_cents ? formatAud(l.price_cents) : "P.O.A")}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full ${l.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>{l.status}</span>
                      {l.boosted && <span className="px-2 py-0.5 rounded-full bg-brand/10 text-brand">Boosted</span>}
                      <span className="text-muted-foreground">{l.views} views</span>
                      <button onClick={() => toggleBoost(l)} className="text-brand hover:underline">{l.boosted ? "Unboost" : "Boost"}</button>
                      <button onClick={() => toggleStatus(l)} className="text-brand hover:underline">{l.status === "active" ? "Pause" : "Activate"}</button>
                      <button onClick={() => deleteListing(l)} className="text-destructive hover:underline">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "enquiries" && (
          <section className="mt-5">
            {enquiries.length === 0 ? (
              <div className="text-sm text-muted-foreground">No enquiries yet.</div>
            ) : (
              <div className="rounded-xl border border-border bg-card divide-y">
                {enquiries.map((e) => {
                  const listing = listings.find((l) => l.id === e.listing_id);
                  const statusStyles: Record<string, string> = {
                    new: "bg-brand/10 text-brand",
                    read: "bg-muted text-muted-foreground",
                    replied: "bg-green-100 text-green-700",
                    archived: "bg-muted text-muted-foreground line-through",
                  };
                  return (
                    <div key={e.id} className="p-4">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold flex items-center gap-2 flex-wrap">
                            <span className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full ${statusStyles[e.status] ?? statusStyles.new}`}>{e.status}</span>
                            {e.name} <span className="text-muted-foreground font-normal">&lt;<a className="hover:underline" href={`mailto:${e.email}`}>{e.email}</a>&gt;</span>
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {new Date(e.created_at).toLocaleString()}{e.phone ? ` · ${e.phone}` : ""}
                            {listing && <> · re: <Link to="/listings/$slug" params={{ slug: listing.slug }} className="hover:underline">{listing.title}</Link></>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          {e.status === "new" && <button onClick={() => setEnquiryStatus(e.id, "read")} className="text-brand hover:underline">Mark read</button>}
                          {e.status !== "replied" && <a href={`mailto:${e.email}?subject=Re: ${encodeURIComponent(listing?.title ?? "your enquiry")}`} onClick={() => setEnquiryStatus(e.id, "replied")} className="text-brand hover:underline">Reply</a>}
                          {e.status !== "archived" ? (
                            <button onClick={() => setEnquiryStatus(e.id, "archived")} className="text-muted-foreground hover:underline">Archive</button>
                          ) : (
                            <button onClick={() => setEnquiryStatus(e.id, "read")} className="text-muted-foreground hover:underline">Restore</button>
                          )}
                        </div>
                      </div>
                      <p className="text-sm mt-2 whitespace-pre-wrap">{e.message}</p>
                    </div>
                  );
                })}
              </div>

            )}
          </section>
        )}

        {tab === "saved" && (
          <section className="mt-5">
            {saved.length === 0 ? (
              <div className="text-sm text-muted-foreground">No saved listings yet. Browse <Link to="/listings" className="text-brand hover:underline">all listings</Link>.</div>
            ) : (
              <div className="rounded-xl border border-border bg-card divide-y">
                {saved.map((s: any) => {
                  const l = s.listings;
                  if (!l) return null;
                  return (
                    <div key={s.listing_id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <Link to="/listings/$slug" params={{ slug: l.slug }} className="font-semibold hover:text-brand truncate block">{l.title}</Link>
                        <div className="text-xs text-muted-foreground mt-0.5">{l.industry} · {l.location_city || l.location_state || "Australia"}</div>
                      </div>
                      <button onClick={() => unsave(s.listing_id)} className="text-xs text-destructive hover:underline">Remove</button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-xs uppercase text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
    </div>
  );
}
