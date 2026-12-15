import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { formatListingPrice } from "@/lib/geo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { scoreListing, GRADE_STYLES } from "@/lib/listing-score";
import { ImportFromUrl, ImportListings } from "@/components/site/ImportListings";
import { removeStorageUrls } from "@/lib/storage-paths";
import { commerceCapacitySchema, type CommerceCapacity } from '@/lib/commerce-capacity';
import { SITE_URL } from "@/lib/seo";
import { Download, Trash2, BellRing, BellOff, LinkIcon, Check, Radar } from "lucide-react";
import { DealPackCreditNotice } from "@/components/site/DealPackCreditNotice";
import { dealPackNotice, parseDealPackCredit, parsePlanActive, type FreeDealPackCredit } from "@/lib/deal-pack-entitlement";
import {
  Bar, BarChart, LabelList, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis,
} from "recharts";

type Search = { session_id?: string; checkout?: string };

const CHART_BLUE = "#1f83b8"; // brand hue, darkened to pass 3:1 on the light surface

export const Route = createFileRoute("/dashboard")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    session_id: typeof s.session_id === "string" ? s.session_id : undefined,
    checkout: typeof s.checkout === "string" ? s.checkout : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Dashboard — Utopia.Broker" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Manage your Utopia.Broker listings, buyer enquiries, saved searches and deal performance." },
      { property: "og:title", content: "Dashboard — Utopia.Broker" },
      { property: "og:description", content: "Manage your Utopia.Broker listings, buyer enquiries, saved searches and deal performance." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { user, profile, loading } = useAuth();
  const { session_id } = useSearch({ from: "/dashboard" });
  const nav = useNavigate();
  const [capacity, setCapacity] = useState<CommerceCapacity | null>(null);
  const [internalUnlimited, setInternalUnlimited] = useState(false);
  const [credits, setCredits] = useState<{ standard: number; boosted: number }>({ standard: 0, boosted: 0 });
  const [listings, setListings] = useState<any[]>([]);
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [saved, setSaved] = useState<any[]>([]);
  const [searches, setSearches] = useState<any[]>([]);
  const [searchesAvailable, setSearchesAvailable] = useState(true);
  const [demand, setDemand] = useState<{ total: number; byIndustry: { name: string; count: number }[] } | null>(null);
  const [ndaRequests, setNdaRequests] = useState<any[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [copiedReport, setCopiedReport] = useState<string | null>(null);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [dealCredit, setDealCredit] = useState<FreeDealPackCredit | null>(null);
  const [dealPlanActive, setDealPlanActive] = useState(false);
  const [dealPlanKnown, setDealPlanKnown] = useState(false);
  const [tab, setTab] = useState<"listings" | "performance" | "enquiries" | "nda" | "matches" | "saved" | "searches">("listings");

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: "/dashboard" } });
  }, [loading, user, nav]);

  useEffect(() => {
    if (!user) return;
    refresh();
  }, [user?.id]);

  useEffect(() => {
    if (!user || !session_id) return;
    setVerifyMsg("Checkout returned. Only a verified payment notification activates your purchase. Refresh to see confirmed entitlements.");
    refresh();
  }, [session_id, user?.id]);

  async function refresh() {
    if (!user) return;
    const [creditRes, planRes] = await Promise.all([
      supabase.rpc("my_deal_pack_credit"),
      supabase.rpc("broker_entitlements"),
    ]);
    if (!creditRes.error && !planRes.error) {
      setDealCredit(parseDealPackCredit(creditRes.data));
      setDealPlanActive(parsePlanActive(planRes.data));
      setDealPlanKnown(true);
    } else {
      setDealCredit(null);
      setDealPlanKnown(false);
    }
    const capacityResult = await supabase.rpc("get_commerce_capacity");
    const parsedCapacity = commerceCapacitySchema.safeParse(capacityResult.data);
    if (parsedCapacity.success) setCapacity(parsedCapacity.data);
    const [{ data: c }, { data: l }, { data: s }, searchRes] = await Promise.all([
      supabase.from("ad_credits").select("*").eq("user_id", user!.id).maybeSingle(),
      supabase.from("listings").select("*").eq("owner_id", user!.id).order("created_at", { ascending: false }),
      supabase.from("saved_listings").select("listing_id, created_at, listings(*)").eq("user_id", user!.id).order("created_at", { ascending: false }),
      (supabase as any).from("saved_searches").select("*").eq("user_id", user!.id).order("created_at", { ascending: false }),
    ]);
    setInternalUnlimited(c?.legacy_unlimited ?? false);
    setCredits({ standard: (c?.standard_remaining ?? 0) + (c?.private_remaining ?? 0), boosted: c?.boosted_remaining ?? 0 });
    setListings(l ?? []);
    setSaved(s ?? []);
    if (searchRes.error) setSearchesAvailable(false);
    else { setSearchesAvailable(true); setSearches(searchRes.data ?? []); }

    const ids = (l ?? []).map((x) => x.id);
    if (ids.length) {
      const { data: e } = await supabase.from("enquiries").select("*").in("listing_id", ids).order("created_at", { ascending: false });
      setEnquiries(e ?? []);
      // NDA access requests for confidential listings; absent until migration runs.
      try {
        const { data: nda, error: ndaErr } = await supabase.from("nda_requests").select("*").in("listing_id", ids).order("signed_at", { ascending: false });
        if (!ndaErr) setNdaRequests(nda ?? []);
      } catch { /* table not deployed yet */ }
    } else { setEnquiries([]); setNdaRequests([]); }

    // Buyer match notifications; absent until migration runs.
    try {
      const { data: n, error: nErr } = await supabase
        .from("notifications").select("*, listings(slug, title, status)")
        .eq("user_id", user!.id).order("created_at", { ascending: false }).limit(50);
      if (!nErr) setMatches(n ?? []);
    } catch { /* table not deployed yet */ }

    // Buyer demand intel — hide the panel gracefully if the RPC isn't deployed yet.
    try {
      const { data: d, error: dErr } = await supabase.rpc("get_buyer_demand", {});
      if (!dErr && d && typeof d === "object") {
        const byIndustry = Object.entries((d as any).by_industry ?? {})
          .map(([name, count]) => ({ name, count: Number(count) }))
          .sort((a, b) => b.count - a.count);
        setDemand({ total: Number((d as any).total ?? 0), byIndustry });
      }
    } catch { /* RPC not available yet */ }
  }

  async function copyReportLink(l: any) {
    if (!l.vendor_report_token) return;
    const url = `${SITE_URL}/report/${l.vendor_report_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedReport(l.id);
      setTimeout(() => setCopiedReport(null), 2000);
    } catch {
      window.open(url, "_blank");
    }
  }

  async function toggleStatus(l: any) {
    const next = l.status !== "active";
    const { error } = await supabase.rpc("set_listing_publication", { p_listing_id: l.id, p_publish: next });
    if (error) { setVerifyMsg(error.message); return; }
    setVerifyMsg(next ? "Listing published." : "Listing paused. Its active slot is available for another listing.");
    refresh();
  }
  async function deleteListing(l: any) {
    if (!confirm(`Delete "${l.title}"? This cannot be undone.`)) return;
    const { error } = await supabase.from("listings").delete().eq("id", l.id);
    if (!error) {
      const urls: string[] = [...new Set([...(l.images ?? []), l.image_url].filter(Boolean))];
      removeStorageUrls(urls);
    }
    refresh();
  }
  async function toggleBoost(l: any) {
    const next = !l.boosted;
    const { error } = await supabase.rpc("set_listing_boost", { p_listing_id: l.id, p_boosted: next });
    if (error) { setVerifyMsg(error.message); return; }
    setVerifyMsg(next ? "Boost applied." : "Boost removed. Its original boost capacity remains redeemed.");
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
  async function decideNda(id: string, status: "approved" | "declined") {
    await supabase.from("nda_requests").update({ status, decided_at: new Date().toISOString() }).eq("id", id);
    refresh();
  }
  async function markMatchRead(id: string) {
    await supabase.from("notifications").update({ read: true }).eq("id", id);
    setMatches((prev) => prev.map((m) => (m.id === id ? { ...m, read: true } : m)));
  }
  async function dismissMatch(id: string) {
    await supabase.from("notifications").delete().eq("id", id);
    setMatches((prev) => prev.filter((m) => m.id !== id));
  }
  async function viewFundsDoc(path: string) {
    const { data, error } = await supabase.storage.from("nda-docs").createSignedUrl(path, 60 * 10);
    if (error || !data?.signedUrl) { alert("Couldn't open the statement — try again shortly."); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  }
  async function deleteSearch(id: string) {
    await (supabase as any).from("saved_searches").delete().eq("id", id);
    refresh();
  }
  async function toggleAlerts(s: any) {
    await (supabase as any).from("saved_searches").update({ email_alerts: !s.email_alerts }).eq("id", s.id);
    refresh();
  }

  function exportEnquiriesCsv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [
      ["Date", "Listing", "Name", "Email", "Phone", "Status", "Message"],
      ...enquiries.map((e) => {
        const listing = listings.find((l) => l.id === e.listing_id);
        return [new Date(e.created_at).toISOString(), listing?.title ?? "", e.name, e.email, e.phone ?? "", e.status, e.message];
      }),
    ];
    const csv = rows.map((r) => r.map(esc).join(",")).join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `utopia-broker-enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const totalViews = useMemo(() => listings.reduce((sum, l) => sum + (l.views ?? 0), 0), [listings]);
  const conversion = totalViews > 0 ? ((enquiries.length / totalViews) * 100).toFixed(1) : null;

  const viewsData = useMemo(() =>
    [...listings]
      .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
      .slice(0, 8)
      .map((l) => ({ name: l.title.length > 28 ? l.title.slice(0, 27) + "…" : l.title, views: l.views ?? 0 })),
    [listings]);

  const pipelineData = useMemo(() => {
    const stages = ["new", "read", "replied", "archived"] as const;
    return stages.map((s) => ({
      name: s.charAt(0).toUpperCase() + s.slice(1),
      count: enquiries.filter((e) => e.status === s).length,
    }));
  }, [enquiries]);

  if (loading || !user) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;

  const accountLabel = { buyer: "Buyer", private_seller: "Private seller", broker: "Broker" }[profile?.account_type ?? "buyer"];
  const unlimited = internalUnlimited;

  return (
    <div className="min-h-screen bg-muted/30">
      <SiteHeader />

      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Welcome{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}</h1>
            <p className="text-sm text-muted-foreground">{accountLabel} · {user.email}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="bg-brand hover:bg-brand/90 text-brand-foreground"><Link to="/sell">+ Post a listing</Link></Button>
            <Button asChild variant="outline"><Link to="/account">Edit profile</Link></Button>
            <Button asChild variant="outline"><Link to="/pricing">Plans & billing</Link></Button>
          </div>
        </div>

        {profile?.account_type === "broker" && (
          <DealPackCreditNotice
            kind={dealPackNotice({
              credit: dealCredit,
              planActive: dealPlanActive,
              planKnown: dealPlanKnown,
              emailVerified: Boolean(user.email_confirmed_at),
            })}
            placement="dashboard"
          />
        )}

        {capacity?.model === 'slots' && <div className="mt-5 flex flex-wrap gap-5 border-y border-border py-4 text-sm"><span>Active listings: <strong>{capacity.activeListings} / {capacity.slots}</strong></span><span>Users: <strong>{capacity.activeUsers} / {capacity.seats}</strong></span><span>Paid period ends: {capacity.periodEnd ? new Date(capacity.periodEnd).toLocaleDateString('en-AU') : 'Not confirmed'}</span></div>}
        {verifyMsg && <div className="mt-4 rounded-xl border border-brand/30 bg-brand/5 text-sm p-3">{verifyMsg}</div>}

        {profile?.account_type === "broker" && !profile?.company_name && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 text-sm p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-amber-900">Complete your broker profile to appear in the public directory and brand your listings.</span>
            <Link to="/account" className="font-semibold text-brand hover:underline">Set up profile →</Link>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
          <Stat label="Standard credits" value={unlimited ? "∞" : credits.standard} />
          <Stat label="Boosted credits" value={unlimited ? "∞" : credits.boosted} />
          <Stat label="Total views" value={totalViews} />
          <Stat label="Enquiries" value={enquiries.length} sub={conversion ? `${conversion}% of views` : undefined} />
        </div>

        <div className="mt-8 border-b border-border flex gap-6 text-sm overflow-x-auto">
          {([
            ["listings", `Your listings (${listings.length})`],
            ["performance", "Performance"],
            ["enquiries", `Enquiries (${enquiries.length}${enquiries.filter((e) => e.status === "new").length ? ` · ${enquiries.filter((e) => e.status === "new").length} new` : ""})`],
            ["nda", `NDA requests (${ndaRequests.length}${ndaRequests.filter((r) => r.status === "pending").length ? ` · ${ndaRequests.filter((r) => r.status === "pending").length} pending` : ""})`],
            ["matches", `Alerts (${matches.length}${matches.filter((m) => !m.read).length ? ` · ${matches.filter((m) => !m.read).length} new` : ""})`],
            ["saved", `Saved (${saved.length})`],
            ["searches", `Saved searches (${searches.length})`],
          ] as const).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`pb-3 -mb-px border-b-2 font-semibold whitespace-nowrap ${tab === k ? "border-brand text-brand" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              {label}
            </button>
          ))}
        </div>

        {tab === "listings" && (
          <section className="mt-5">
            <ImportFromUrl />
            <ImportListings />
            {listings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                No listings yet. <Link to="/sell" className="text-brand hover:underline">Post your first listing</Link>{" "}
                or import your existing listings from another platform above.
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-card divide-y">
                {listings.map((l) => {
                  const quality = scoreListing(l);
                  return (
                    <div key={l.id} className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <Link to="/listings/$slug" params={{ slug: l.slug }} className="font-semibold hover:text-brand truncate block">{l.title}</Link>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {l.industry} · {l.location_city || l.location_state || "Australia"} · {l.price_label || (l.price_cents ? formatListingPrice(l.price_cents, l.country) : "P.O.A")}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-xs flex-wrap">
                          <span title={`Listing quality ${quality.score}/100`} className={`px-2 py-0.5 rounded-full font-semibold ${GRADE_STYLES[quality.grade]}`}>
                            Quality {quality.grade}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full ${l.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>{l.status}</span>
                          {l.boosted && <span className="px-2 py-0.5 rounded-full bg-brand/10 text-brand">Boosted</span>}
                          <span className="text-muted-foreground">{l.views} views</span>
                          {l.vendor_report_token && (
                            <button onClick={() => copyReportLink(l)} className="inline-flex items-center gap-1 text-brand hover:underline" title="Copy the live vendor report link to share with the business owner">
                              {copiedReport === l.id ? <><Check className="size-3" /> Copied</> : <><LinkIcon className="size-3" /> Vendor report</>}
                            </button>
                          )}
                          <Link to="/edit/$id" params={{ id: l.id }} className="text-brand hover:underline">Edit</Link>
                          <button onClick={() => toggleBoost(l)} className="text-brand hover:underline">{l.boosted ? "Unboost" : "Boost"}</button>
                          <button onClick={() => toggleStatus(l)} className="text-brand hover:underline">{l.status === "active" ? "Pause" : "Activate"}</button>
                          <button onClick={() => deleteListing(l)} className="text-destructive hover:underline">Delete</button>
                        </div>
                      </div>
                      {quality.grade !== "A" && quality.tips[0] && (
                        <p className="mt-2 text-xs text-muted-foreground">💡 {quality.tips[0]}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === "performance" && (
          <section className="mt-5 space-y-5">
            {listings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                Post a listing to start tracking views and enquiries.
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-border bg-card p-5">
                  <h2 className="font-bold">Views by listing</h2>
                  <p className="text-xs text-muted-foreground mb-4">Your top {viewsData.length} listings by total page views.</p>
                  <ResponsiveContainer width="100%" height={Math.max(120, viewsData.length * 44)}>
                    <BarChart data={viewsData} layout="vertical" margin={{ left: 0, right: 44, top: 0, bottom: 0 }}>
                      <XAxis type="number" hide />
                      <YAxis type="category" dataKey="name" width={200} tickLine={false} axisLine={false}
                        tick={{ fontSize: 12, fill: "oklch(0.5 0.02 80)" }} />
                      <ChartTooltip cursor={{ fill: "rgba(31,131,184,0.06)" }} formatter={(v: number) => [`${v} views`, ""]}
                        contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }} />
                      <Bar dataKey="views" fill={CHART_BLUE} radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}>
                        <LabelList dataKey="views" position="right" style={{ fill: "oklch(0.25 0.024 245)", fontSize: 12, fontWeight: 600 }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="rounded-xl border border-border bg-card p-5">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h2 className="font-bold">Enquiry pipeline</h2>
                      <p className="text-xs text-muted-foreground">Where your {enquiries.length} enquir{enquiries.length === 1 ? "y" : "ies"} sit right now.</p>
                    </div>
                    {enquiries.length > 0 && (
                      <button onClick={exportEnquiriesCsv} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold hover:border-brand hover:text-brand transition">
                        <Download className="size-3.5" /> Export CSV
                      </button>
                    )}
                  </div>
                  {enquiries.length === 0 ? (
                    <p className="text-sm text-muted-foreground mt-4">No enquiries yet — they'll appear here the moment a buyer reaches out.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={4 * 44}>
                      <BarChart data={pipelineData} layout="vertical" margin={{ left: 0, right: 44, top: 8, bottom: 0 }}>
                        <XAxis type="number" hide />
                        <YAxis type="category" dataKey="name" width={90} tickLine={false} axisLine={false}
                          tick={{ fontSize: 12, fill: "oklch(0.5 0.02 80)" }} />
                        <ChartTooltip cursor={{ fill: "rgba(31,131,184,0.06)" }} formatter={(v: number) => [`${v} enquiries`, ""]}
                          contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }} />
                        <Bar dataKey="count" fill={CHART_BLUE} radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}>
                          <LabelList dataKey="count" position="right" style={{ fill: "oklch(0.25 0.024 245)", fontSize: 12, fontWeight: 600 }} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>

                {demand && demand.total > 0 && (
                  <div className="rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center gap-2">
                      <div className="size-9 rounded-full bg-brand/10 text-brand grid place-items-center"><Radar className="size-4" /></div>
                      <div>
                        <h2 className="font-bold">Buyer demand on Utopia.Broker</h2>
                        <p className="text-xs text-muted-foreground">
                          {demand.total} active buyer alert{demand.total === 1 ? "" : "s"} platform-wide. Use this to pitch vendors and pick your next mandate.
                        </p>
                      </div>
                    </div>
                    {demand.byIndustry.length > 0 && (
                      <ResponsiveContainer width="100%" height={Math.max(100, demand.byIndustry.length * 40)}>
                        <BarChart data={demand.byIndustry} layout="vertical" margin={{ left: 0, right: 44, top: 12, bottom: 0 }}>
                          <XAxis type="number" hide />
                          <YAxis type="category" dataKey="name" width={200} tickLine={false} axisLine={false}
                            tick={{ fontSize: 12, fill: "oklch(0.5 0.02 80)" }} />
                          <ChartTooltip cursor={{ fill: "rgba(31,131,184,0.06)" }} formatter={(v: number) => [`${v} buyer alerts`, ""]}
                            contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }} />
                          <Bar dataKey="count" fill={CHART_BLUE} radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}>
                            <LabelList dataKey="count" position="right" style={{ fill: "oklch(0.25 0.024 245)", fontSize: 12, fontWeight: 600 }} />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {tab === "enquiries" && (
          <section className="mt-5">
            {enquiries.length === 0 ? (
              <div className="text-sm text-muted-foreground">No enquiries yet.</div>
            ) : (
              <>
                <div className="flex justify-end mb-3">
                  <button onClick={exportEnquiriesCsv} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold hover:border-brand hover:text-brand transition">
                    <Download className="size-3.5" /> Export CSV
                  </button>
                </div>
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
                            {e.buyer_id && <Link to="/deals/$id" params={{ id: e.id }} className="text-brand hover:underline font-semibold">Deal room</Link>}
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
              </>
            )}
          </section>
        )}

        {tab === "nda" && (
          <section className="mt-5">
            {ndaRequests.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                No NDA requests yet. Mark a listing as a <b>confidential sale</b> in the editor and qualified buyers will
                request access here after accepting a confidentiality undertaking.
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-card divide-y">
                {ndaRequests.map((r) => {
                  const listing = listings.find((l) => l.id === r.listing_id);
                  const chip: Record<string, string> = {
                    pending: "bg-amber-100 text-amber-700",
                    approved: "bg-green-100 text-green-700",
                    declined: "bg-muted text-muted-foreground",
                  };
                  return (
                    <div key={r.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold flex items-center gap-2 flex-wrap">
                          <span className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full ${chip[r.status] ?? chip.pending}`}>{r.status}</span>
                          {r.name} <span className="text-muted-foreground font-normal">&lt;<a className="hover:underline" href={`mailto:${r.email}`}>{r.email}</a>&gt;</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          Undertaking accepted {new Date(r.signed_at).toLocaleString()}
                          {listing && <> · re: <Link to="/listings/$slug" params={{ slug: listing.slug }} className="hover:underline">{listing.title}</Link></>}
                        </div>
                        {r.message && <p className="text-sm mt-1.5 whitespace-pre-wrap">{r.message}</p>}
                        {r.funds_doc_path && (
                          <button onClick={() => viewFundsDoc(r.funds_doc_path)} className="mt-1.5 inline-flex items-center gap-1 text-xs text-brand hover:underline">
                            <Download className="size-3" /> View funds statement
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs shrink-0">
                        {r.status !== "approved" && (
                          <button onClick={() => decideNda(r.id, "approved")} className="rounded-full bg-green-600 text-white px-3 py-1.5 font-semibold hover:bg-green-700">
                            Approve access
                          </button>
                        )}
                        {r.status === "pending" && (
                          <button onClick={() => decideNda(r.id, "declined")} className="rounded-full border border-border px-3 py-1.5 font-semibold text-muted-foreground hover:text-foreground">
                            Decline
                          </button>
                        )}
                        {r.status === "approved" && (
                          <button onClick={() => decideNda(r.id, "declined")} className="text-destructive hover:underline">Revoke</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === "matches" && (
          <section className="mt-5">
            {matches.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                Nothing yet. <Link to="/listings" className="text-brand hover:underline">Save a search</Link> and
                we'll alert you here about matching new listings and shared deal documents.
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-card divide-y">
                {matches.map((m) => (
                  <div key={m.id} className={`p-4 flex flex-wrap items-center justify-between gap-3 ${m.read ? "" : "bg-brand/5"}`}>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold flex items-center gap-2">
                        {!m.read && <span className="size-2 rounded-full bg-brand shrink-0" aria-label="Unread" />}
                        {m.href ? (
                          <a href={m.href} onClick={() => markMatchRead(m.id)} className="hover:text-brand truncate">{m.title}</a>
                        ) : m.listings?.slug && m.listings?.status === "active" ? (
                          <Link to="/listings/$slug" params={{ slug: m.listings.slug }} onClick={() => markMatchRead(m.id)} className="hover:text-brand truncate">
                            {m.title}
                          </Link>
                        ) : (
                          <span className="truncate">{m.title}</span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {m.body} · {new Date(m.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs shrink-0">
                      {!m.read && <button onClick={() => markMatchRead(m.id)} className="text-brand hover:underline">Mark read</button>}
                      <button onClick={() => dismissMatch(m.id)} className="text-muted-foreground hover:text-destructive hover:underline">Dismiss</button>
                    </div>
                  </div>
                ))}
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

        {tab === "searches" && (
          <section className="mt-5">
            {!searchesAvailable ? (
              <div className="text-sm text-muted-foreground">Saved searches aren't available yet — check back shortly.</div>
            ) : searches.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                No saved searches yet. Run a search on the <Link to="/listings" className="text-brand hover:underline">browse page</Link> and hit "Save this search" to get matching listings.
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-card divide-y">
                {searches.map((s: any) => (
                  <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to="/listings"
                        search={{
                          q: s.q ?? undefined,
                          industry: s.industry ?? undefined,
                          state: s.state ?? undefined,
                          franchise: s.franchise ?? undefined,
                          price_min: s.price_min ?? undefined,
                          price_max: s.price_max ?? undefined,
                        }}
                        className="font-semibold hover:text-brand truncate block"
                      >
                        {s.name}
                      </Link>
                      <div className="text-xs text-muted-foreground mt-0.5">Saved {new Date(s.created_at).toLocaleDateString()}</div>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <button onClick={() => toggleAlerts(s)} className={`inline-flex items-center gap-1 hover:underline ${s.email_alerts ? "text-brand" : "text-muted-foreground"}`}>
                        {s.email_alerts ? <><BellRing className="size-3.5" /> Alerts on</> : <><BellOff className="size-3.5" /> Alerts off</>}
                      </button>
                      <button onClick={() => deleteSearch(s.id)} className="inline-flex items-center gap-1 text-destructive hover:underline">
                        <Trash2 className="size-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-xs uppercase text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  );
}
