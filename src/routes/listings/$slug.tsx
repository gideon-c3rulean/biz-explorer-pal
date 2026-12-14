import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatListingPrice } from "@/lib/geo";
import { useAuth } from "@/hooks/use-auth";
import { MapPin, Briefcase, Heart, Share2, Check, Globe, BadgeCheck, Eye, Lock, ShieldCheck, Hourglass } from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard, compactMoney } from "@/components/site/ListingCard";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";
import { getCountry } from "@/lib/geo";
import { EXAMPLE_LISTING_BANNER, EXAMPLE_LISTING_LABEL, isDemonstrationListing, publicInventoryOrFilter } from "@/lib/public-listings";
import { DataRoomPanel } from "@/components/site/DataRoomPanel";

export const Route = createFileRoute("/listings/$slug")({
  loader: async ({ params }) => {
    const { data, error } = await supabase.from("listings").select("*").eq("slug", params.slug).eq("status", "active").maybeSingle();
    if (error || !data) throw notFound();
    const [{ data: seller }, { data: similar }] = await Promise.all([
      supabase.from("public_profiles").select("user_id, account_type, full_name, company_name, bio, website, logo_url").eq("user_id", data.owner_id).maybeSingle(),
      supabase.from("listings").select("*").eq("status", "active").eq("is_confidential", false).eq("industry", data.industry).neq("id", data.id).or(publicInventoryOrFilter()).order("boosted", { ascending: false }).order("created_at", { ascending: false }).limit(3),
    ]);
    const similarPublic = (similar ?? [])
      .filter((row) => !isDemonstrationListing(row.description))
      .map((row) => ({ ...row, is_demo: false }));
    return { listing: data, seller, similar: similarPublic };
  },
  head: ({ loaderData, params }) => {
    const l = loaderData?.listing;
    const isDemo = l ? isDemonstrationListing(l.description) : false;
    const title = l ? `${l.title} — ${isDemo ? "Example listing" : "Business for sale"} on Utopia.Broker` : "Business for sale — Utopia.Broker";
    const description = isDemo
      ? EXAMPLE_LISTING_BANNER
      : (l?.summary || l?.description || "Business for sale on Utopia.Broker").slice(0, 200);
    const url = `https://utopia.broker/listings/${params.slug}`;
    const image = l?.image_url || (Array.isArray(l?.images) ? l?.images?.[0] : null);
    const meta: Array<Record<string, string>> = [
      { title },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:type", content: isDemo ? "website" : "product" },
      ...(isDemo ? [{ name: "robots", content: "noindex, follow" }] : []),
      ...ogLocaleMeta(),
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ];
    if (image && /^https:\/\//.test(image)) {
      meta.push({ property: "og:image", content: image });
      meta.push({ name: "twitter:image", content: image });
    }
    const scripts = l && !isDemo ? [{
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Product",
        name: l.title,
        description,
        image: image || undefined,
        offers: {
          "@type": "Offer",
          priceCurrency: getCountry(l.country).currency,
          price: l.price_cents ? Math.round(l.price_cents / getCountry(l.country).currencyDivisor) : undefined,
          availability: "https://schema.org/InStock",
          url,
        },
        category: l.industry,
        areaServed: [l.location_city, l.location_state].filter(Boolean).join(", ") || getCountry(l.country).name,
      }),
    }] : [];
    return {
      meta,
      links: [{ rel: "canonical", href: url }, ...hreflangLinks(`/listings/${params.slug}`)],
      scripts,
    };
  },
  component: ListingDetail,
});

function ListingDetail() {
  const { listing, seller, similar } = Route.useLoaderData();
  const isDemo = isDemonstrationListing(listing.description);
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("I'd like more information about this business.");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isDemo) return;
    supabase.rpc("increment_listing_views", { p_slug: listing.slug }).then(() => {});
  }, [listing.slug, isDemo]);

  useEffect(() => {
    if (!user) { setSaved(false); return; }
    supabase.from("saved_listings").select("listing_id")
      .eq("user_id", user.id).eq("listing_id", listing.id).maybeSingle()
      .then(({ data }) => setSaved(!!data));
  }, [user?.id, listing.id]);

  async function toggleSave() {
    if (!user) { window.location.href = `/auth?mode=signin&redirect=/listings/${listing.slug}`; return; }
    if (saved) {
      await supabase.from("saved_listings").delete().eq("user_id", user.id).eq("listing_id", listing.id);
      setSaved(false);
    } else {
      await supabase.from("saved_listings").insert({ user_id: user.id, listing_id: listing.id });
      setSaved(true);
    }
  }

  async function share() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) { await navigator.share({ title: listing.title, url }); return; }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* user cancelled */ }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const { error } = await supabase.from("enquiries").insert({
      listing_id: listing.id, name, email, phone, message,
    });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    setSent(true);
  }

  const isBroker = !isDemo && seller?.account_type === "broker";
  const sellerName = isDemo ? "Utopia.Broker (example account)" : (seller?.company_name || seller?.full_name);

  // Product/Offer structured data is emitted in the route head(); here we add
  // the BreadcrumbList to complement it (avoids a duplicate Product schema).
  const origin = siteOrigin();
  const listingUrl = `${origin}/listings/${listing.slug}`;
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: origin || undefined },
      { "@type": "ListItem", position: 2, name: "Businesses for sale", item: `${origin}/listings` },
      { "@type": "ListItem", position: 3, name: listing.industry, item: `${origin}/listings?industry=${encodeURIComponent(listing.industry)}` },
      { "@type": "ListItem", position: 4, name: listing.title, item: listingUrl },
    ],
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <JsonLd data={breadcrumbSchema} />
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-4 py-8 w-full flex-1">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5 flex-wrap">
          <Link to="/" className="hover:text-foreground">Home</Link>
          <span>/</span>
          <Link to="/listings" className="hover:text-foreground">Businesses for sale</Link>
          <span>/</span>
          <Link to="/listings" search={{ industry: listing.industry }} className="hover:text-foreground">{listing.industry}</Link>
          <span>/</span>
          <span className="text-foreground/80 truncate max-w-[16rem]">{listing.title}</span>
        </nav>

        {isDemo && (
          <div className="mb-5 border border-border bg-muted px-4 py-3 text-sm leading-6">
            <p className="font-medium">{EXAMPLE_LISTING_LABEL}</p>
            <p className="mt-1 text-muted-foreground">{EXAMPLE_LISTING_BANNER}</p>
          </div>
        )}

        <div className="grid lg:grid-cols-[1fr_360px] gap-8">
          <article className="min-w-0">
            {(() => {
              const gallery: string[] = (listing.images && listing.images.length > 0)
                ? listing.images
                : (listing.image_url ? [listing.image_url] : []);
              const ref = `UB-${(listing.id ?? "").replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 4).padEnd(4, "X")}`;
              return (
                <>
                  {/* Dossier masthead — the deal identity sits on the plate */}
                  <div className="relative overflow-hidden border border-border bg-secondary">
                    <div className="relative aspect-[16/9] max-h-[460px]">
                      {gallery[0] ? (
                        <img src={gallery[0]} alt={listing.title} className="absolute inset-0 size-full object-cover" />
                      ) : (
                        <div className="absolute inset-0 grid place-items-center text-muted-foreground text-sm">No image</div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-foreground/90 via-foreground/35 to-foreground/10" />
                      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-5">
                        <span className="font-mono text-[10px] tracking-[0.18em] text-background/80">{ref}</span>
                        <span className="flex flex-wrap justify-end gap-1.5">
                          {listing.boosted && !isDemo && (
                            <span className="bg-background px-2 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-foreground">Priority</span>
                          )}
                          {isDemo && (
                            <span className="bg-background px-2 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-foreground">Example</span>
                          )}
                          {listing.is_franchise && (
                            <span className="border border-background/50 px-2 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-background">Franchise</span>
                          )}
                          {listing.is_confidential && (
                            <span className="inline-flex items-center gap-1 border border-background/50 px-2 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-background">
                              <Lock className="size-2.5" /> Confidential
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
                        <p className="text-[10px] uppercase tracking-[0.16em] text-background/70">
                          {[listing.industry, [listing.location_city, listing.location_state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
                        </p>
                        <h1 className="mt-2 max-w-3xl text-2xl sm:text-4xl font-medium leading-tight tracking-tight text-background">{listing.title}</h1>
                      </div>
                    </div>
                  </div>

                  {/* Actions rail */}
                  <div className="flex flex-wrap items-center gap-3 border-x border-b border-border px-5 py-3 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1"><MapPin className="size-4" />{[listing.location_city, listing.location_state].filter(Boolean).join(", ") || "—"}</span>
                    <span className="flex items-center gap-1"><Briefcase className="size-4" />{listing.industry}</span>
                    {!isDemo && (listing.views ?? 0) > 0 && <span className="flex items-center gap-1"><Eye className="size-4" />{listing.views} views</span>}
                    <span className="ml-auto flex gap-2">
                      <button onClick={share} className="inline-flex items-center gap-1.5 border border-border bg-background px-3 py-1.5 text-xs hover:border-foreground/40">
                        {copied ? <Check className="size-3.5 text-green-600" /> : <Share2 className="size-3.5" />}
                        {copied ? "Copied" : "Share"}
                      </button>
                      <button onClick={toggleSave} className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs ${saved ? "border-brand bg-brand/10 text-brand" : "border-border bg-background hover:border-foreground/40"}`}>
                        <Heart className={`size-3.5 ${saved ? "fill-current" : ""}`} />
                        {saved ? "Saved" : "Save"}
                      </button>
                    </span>
                  </div>

                  {/* Metric ledger */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-l border-t border-border">
                    {[
                      { k: "Asking", v: listing.price_label || (listing.price_cents ? formatListingPrice(listing.price_cents, listing.country) : "P.O.A") },
                      { k: "Revenue", v: compactMoney(listing.revenue_cents, listing.country) },
                      { k: "EBITDA", v: compactMoney(listing.ebitda_cents, listing.country) },
                      { k: "Multiple", v: listing.price_cents && listing.ebitda_cents ? `${(listing.price_cents / listing.ebitda_cents).toFixed(1)}×` : "—" },
                      { k: "Employees", v: listing.employees ?? "—" },
                      { k: "Established", v: listing.established_year ?? "—" },
                    ].map((m) => (
                      <div key={m.k} className="border-r border-b border-border px-4 py-4">
                        <p className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground">{m.k}</p>
                        <p className="mt-1.5 text-[15px] font-medium tabular-nums leading-snug break-words">{m.v}</p>
                      </div>
                    ))}
                  </div>

                  {gallery.length > 1 && (
                    <div className="mt-5 grid grid-cols-3 sm:grid-cols-4 gap-3">
                      {gallery.slice(1).map((src, i) => (
                        <a key={i} href={src} target="_blank" rel="noreferrer" className="relative aspect-[4/3] overflow-hidden border border-border bg-muted">
                          <img src={src} alt={`${listing.title} — photo ${i + 2}`} loading="lazy" className="absolute inset-0 size-full object-cover transition duration-700 hover:scale-[1.04]" />
                        </a>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}

            <h2 className="text-xl font-bold mt-8 mb-2">About the business</h2>
            <p className="whitespace-pre-wrap break-words text-foreground/90 leading-relaxed">{listing.description || listing.summary || "No description provided."}</p>
          </article>

          <aside className="lg:sticky lg:top-20 self-start space-y-4">
            {listing.is_confidential && <NdaAccess listingId={listing.id} slug={listing.slug} />}
            <DataRoomPanel listingId={listing.id} />
            {/* Seller / broker card */}
            {sellerName && (
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center gap-3">
                  {!isDemo && seller?.logo_url ? (
                    <img src={seller.logo_url} alt={`${sellerName} logo`} className="size-12 rounded-full object-cover border border-border" />
                  ) : (
                    <div className="size-12 rounded-full bg-navy text-white grid place-items-center font-bold text-lg">
                      {sellerName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold truncate flex items-center gap-1.5">
                      {sellerName}
                      {isBroker && <BadgeCheck className="size-4 text-brand shrink-0" />}
                    </div>
                    <div className="text-xs text-muted-foreground">{isDemo ? "Example account" : isBroker ? "Business broker" : "Private seller"}</div>
                  </div>
                </div>
                {!isDemo && seller?.bio && <p className="text-sm text-muted-foreground mt-3 line-clamp-3">{seller.bio}</p>}
                {isDemo && <p className="text-sm text-muted-foreground mt-3">Fictional sample. This is not a brokerage you can instruct.</p>}
                {!isDemo && (
                <div className="mt-3 space-y-1.5 text-sm">
                  {seller?.website && (
                    <a href={seller.website.startsWith("http") ? seller.website : `https://${seller.website}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-foreground/80 hover:text-brand">
                      <Globe className="size-4" />Website
                    </a>
                  )}
                </div>
                )}
                {isBroker && seller?.user_id && (
                  <Link to="/brokers/$id" params={{ id: seller.user_id }} className="mt-3 inline-block text-sm text-brand hover:underline">
                    View all listings by this broker ›
                  </Link>
                )}
              </div>
            )}

            {/* Enquiry */}
            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-bold text-lg">{isDemo ? "Example listing" : "Enquire"}</h2>
              {isDemo ? (
                <div className="mt-3">
                  <p className="text-sm text-muted-foreground">This business is fictional. Enquiries are not monitored.</p>
                  <Button asChild className="mt-4 w-full bg-brand hover:bg-brand/90 text-brand-foreground">
                    <Link to="/auth" search={{ mode: "signup", account: "broker", redirect: "/onboarding" }}>Create your free broker account to publish a listing like this</Link>
                  </Button>
                </div>
              ) : sent ? (
                <p className="mt-3 text-sm text-green-700">Thanks — your enquiry has been sent to the seller.</p>
              ) : (
                <form onSubmit={send} className="mt-3 space-y-3">
                  <div><Label htmlFor="n">Your name</Label><Input id="n" required value={name} onChange={(e) => setName(e.target.value)} /></div>
                  <div><Label htmlFor="e">Email</Label><Input id="e" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                  <div><Label htmlFor="p">Phone (optional)</Label><Input id="p" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
                  <div><Label htmlFor="m">Message</Label><Textarea id="m" rows={4} required value={message} onChange={(e) => setMessage(e.target.value)} /></div>
                  {err && <p className="text-sm text-destructive">{err}</p>}
                  <Button disabled={busy} type="submit" className="w-full bg-brand hover:bg-brand/90 text-brand-foreground">{busy ? "Sending…" : "Send enquiry"}</Button>
                </form>
              )}
            </div>
          </aside>
        </div>

        {similar.length > 0 && (
          <section className="mt-12">
            <div className="flex items-baseline justify-between mb-4">
              <h2 className="text-xl font-bold">Similar businesses in {listing.industry}</h2>
              <Link to="/listings" search={{ industry: listing.industry }} className="text-sm text-brand hover:underline">View all ›</Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {similar.map((l: any) => <ListingCard key={l.id} listing={l} />)}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="text-xs uppercase text-muted-foreground">{label}</div>
      <div className="font-semibold mt-1">{value}</div>
    </div>
  );
}

/**
 * NDA gate for confidential listings. Access control is enforced by RLS:
 * listing_confidential is only readable once the buyer's request is approved,
 * so this component simply reflects whatever the database allows.
 */
function NdaAccess({ listingId, slug }: { listingId: string; slug: string }) {
  const { user } = useAuth();
  const [request, setRequest] = useState<{ status: "pending" | "approved" | "declined" } | null>(null);
  const [confidential, setConfidential] = useState<{ business_name: string | null; details: string | null } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [fundsDoc, setFundsDoc] = useState<{ path: string; label: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!user) { setLoaded(true); return; }
    setEmail((e) => e || user.email || "");
    (async () => {
      try {
        const { data: req } = await supabase.from("nda_requests").select("status")
          .eq("listing_id", listingId).eq("buyer_id", user.id).maybeSingle();
        setRequest(req ?? null);
        if (req?.status === "approved") {
          const { data: conf } = await supabase.from("listing_confidential")
            .select("business_name, details").eq("listing_id", listingId).maybeSingle();
          setConfidential(conf ?? null);
        }
      } catch { /* tables not deployed yet — show the request form states */ }
      setLoaded(true);
    })();
  }, [user?.id, listingId]);

  async function uploadFunds(file: File | undefined) {
    if (!file || !user) return;
    if (file.size > 10 * 1024 * 1024) { setErr("The statement must be under 10MB."); return; }
    setUploading(true); setErr(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "pdf";
      const path = `${user.id}/${listingId}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("nda-docs").upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) { setErr(upErr.message); return; }
      setFundsDoc({ path, label: file.name });
    } finally { setUploading(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !agreed) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.from("nda_requests").insert({
      listing_id: listingId, buyer_id: user.id, name, email, message: message || null,
      funds_doc_path: fundsDoc?.path ?? null,
    });
    setBusy(false);
    if (error) {
      setErr(/schema cache|does not exist/i.test(error.message)
        ? "Confidential access requests aren't enabled on the server yet — please contact the agent via the enquiry form below."
        : error.message);
      return;
    }
    setRequest({ status: "pending" });
  }

  return (
    <div className="rounded-xl border border-navy/20 bg-card p-5">
      <h2 className="font-bold text-lg flex items-center gap-2"><Lock className="size-4 text-navy" /> Confidential details</h2>

      {!loaded ? (
        <p className="mt-3 text-sm text-muted-foreground">Checking your access…</p>
      ) : !user ? (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            The seller has kept identifying details private. Sign in to request access under a confidentiality undertaking.
          </p>
          <Button asChild className="mt-3 w-full bg-navy hover:bg-navy/90 text-white">
            <Link to="/auth" search={{ mode: "signin", redirect: `/listings/${slug}` } as never}>Sign in to request access</Link>
          </Button>
        </>
      ) : request?.status === "approved" ? (
        <div className="mt-3">
          <p className="inline-flex items-center gap-1.5 text-sm text-green-700 font-semibold">
            <ShieldCheck className="size-4" /> Access granted
          </p>
          {confidential?.business_name && (
            <p className="mt-2 text-sm"><span className="text-muted-foreground">Business:</span> <b>{confidential.business_name}</b></p>
          )}
          <p className="mt-2 text-sm whitespace-pre-wrap break-words max-h-72 overflow-y-auto leading-relaxed">
            {confidential?.details || "The seller hasn't added confidential details yet — use the enquiry form below to follow up."}
          </p>
        </div>
      ) : request?.status === "pending" ? (
        <p className="mt-3 text-sm text-muted-foreground inline-flex items-start gap-2">
          <Hourglass className="size-4 text-brand shrink-0 mt-0.5" />
          Your request is with the seller's agent. You'll see the full details here once it's approved.
        </p>
      ) : request?.status === "declined" ? (
        <p className="mt-3 text-sm text-muted-foreground">
          The agent hasn't granted access for this listing. You can still send a general enquiry below.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-3">
          <p className="text-sm text-muted-foreground">
            Request the business name, exact location and detailed financials under a confidentiality undertaking.
          </p>
          <div><Label htmlFor="nda-n">Your name</Label><Input id="nda-n" required value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label htmlFor="nda-e">Email</Label><Input id="nda-e" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div><Label htmlFor="nda-m">Why are you interested? (optional)</Label><Textarea id="nda-m" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} /></div>
          <div>
            <Label>Proof of funds (optional — speeds up approval)</Label>
            <label className="mt-1.5 flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground hover:border-brand hover:text-brand cursor-pointer transition">
              <span className="font-semibold">{uploading ? "Uploading…" : fundsDoc ? `✓ ${fundsDoc.label}` : "Attach a bank or finance statement"}</span>
              <span className="ml-auto">PDF / image · 10MB</span>
              <input type="file" accept=".pdf,image/*" className="hidden" disabled={uploading}
                onChange={(e) => { uploadFunds(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <p className="mt-1 text-[11px] text-muted-foreground">Stored privately — visible only to you and this listing's agent.</p>
          </div>
          <label className="flex items-start gap-2 text-xs text-muted-foreground">
            <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5" />
            <span>
              I agree to keep all information disclosed about this business strictly confidential, to use it solely to
              evaluate a potential purchase, and not to contact staff, suppliers or customers.
            </span>
          </label>
          {err && <p className="text-sm text-destructive">{err}</p>}
          <Button disabled={busy || !agreed} type="submit" className="w-full bg-navy hover:bg-navy/90 text-white">
            {busy ? "Sending…" : "Agree & request access"}
          </Button>
        </form>
      )}
    </div>
  );
}
