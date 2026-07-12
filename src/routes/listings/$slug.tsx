import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatListingPrice } from "@/lib/geo";
import { useAuth } from "@/hooks/use-auth";
import { MapPin, Briefcase, Heart, Share2, Check, Globe, Phone, BadgeCheck, Eye, Lock, ShieldCheck, Hourglass } from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard } from "@/components/site/ListingCard";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";
import { getCountry } from "@/lib/geo";

export const Route = createFileRoute("/listings/$slug")({
  loader: async ({ params }) => {
    const { data, error } = await supabase.from("listings").select("*").eq("slug", params.slug).eq("status", "active").maybeSingle();
    if (error || !data) throw notFound();
    const [{ data: seller }, { data: similar }] = await Promise.all([
      supabase.from("profiles").select("user_id, account_type, full_name, company_name, phone, bio, website, logo_url").eq("user_id", data.owner_id).maybeSingle(),
      supabase.from("listings").select("*").eq("status", "active").eq("industry", data.industry).neq("id", data.id).order("boosted", { ascending: false }).order("created_at", { ascending: false }).limit(3),
    ]);
    return { listing: data, seller, similar: similar ?? [] };
  },
  head: ({ loaderData, params }) => {
    const l = loaderData?.listing;
    const title = l ? `${l.title} — Business for sale on Utopia.Broker` : "Business for sale — Utopia.Broker";
    const description = (l?.summary || l?.description || "Business for sale on Utopia.Broker").slice(0, 200);
    const url = `https://utopia.broker/listings/${params.slug}`;
    const image = l?.image_url || (Array.isArray(l?.images) ? l?.images?.[0] : null);
    const meta: Array<Record<string, string>> = [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:type", content: "product" },
      ...ogLocaleMeta(),
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ];
    if (image) {
      meta.push({ property: "og:image", content: image });
      meta.push({ name: "twitter:image", content: image });
    }
    const scripts = l ? [{
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Product",
        name: l.title,
        description,
        image: image || undefined,
        offers: {
          "@type": "Offer",
          priceCurrency: getCountry((l as any).country).currency,
          price: l.price_cents ? Math.round(l.price_cents / getCountry((l as any).country).currencyDivisor) : undefined,
          availability: "https://schema.org/InStock",
          url,
        },
        category: l.industry,
        areaServed: [l.location_city, l.location_state].filter(Boolean).join(", ") || "Australia",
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
    supabase.rpc("increment_listing_views", { p_slug: listing.slug }).then(() => {});
  }, [listing.slug]);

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

  const isBroker = seller?.account_type === "broker";
  const sellerName = seller?.company_name || seller?.full_name;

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

        <div className="grid lg:grid-cols-[1fr_360px] gap-8">
          <article className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              {listing.boosted && <span className="inline-block text-xs uppercase tracking-wider bg-brand/10 text-brand px-2 py-0.5 rounded-full">Boosted listing</span>}
              {listing.is_confidential && (
                <span className="inline-flex items-center gap-1 text-xs uppercase tracking-wider bg-navy text-white px-2 py-0.5 rounded-full">
                  <Lock className="size-3" /> Confidential sale
                </span>
              )}
            </div>
            <div className="flex items-start justify-between gap-4">
              <h1 className="text-3xl font-bold">{listing.title}</h1>
              <div className="flex gap-2 shrink-0">
                <button onClick={share} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-2 text-sm hover:border-brand/40">
                  {copied ? <Check className="size-4 text-green-600" /> : <Share2 className="size-4" />}
                  {copied ? "Copied" : "Share"}
                </button>
                <button onClick={toggleSave} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm ${saved ? "border-brand bg-brand/10 text-brand" : "border-border bg-white hover:border-brand/40"}`}>
                  <Heart className={`size-4 ${saved ? "fill-current" : ""}`} />
                  {saved ? "Saved" : "Save"}
                </button>
              </div>
            </div>
            <p className="text-muted-foreground mt-1 flex items-center gap-3 text-sm flex-wrap">
              <span className="flex items-center gap-1"><MapPin className="size-4" />{[listing.location_city, listing.location_state].filter(Boolean).join(", ") || "Australia"}</span>
              <span className="flex items-center gap-1"><Briefcase className="size-4" />{listing.industry}</span>
              {(listing.views ?? 0) > 0 && <span className="flex items-center gap-1"><Eye className="size-4" />{listing.views} views</span>}
            </p>

            {(() => {
              const gallery: string[] = (listing.images && listing.images.length > 0)
                ? listing.images
                : (listing.image_url ? [listing.image_url] : []);
              if (gallery.length === 0) return null;
              return (
                <div className="mt-5 grid gap-3">
                  <img src={gallery[0]} alt={listing.title} className="w-full rounded-xl border border-border bg-muted object-cover max-h-[420px]" />
                  {gallery.length > 1 && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                      {gallery.slice(1).map((src, i) => (
                        <a key={i} href={src} target="_blank" rel="noreferrer" className="relative aspect-[4/3] rounded-lg overflow-hidden border border-border bg-muted">
                          <img src={src} alt={`${listing.title} — photo ${i + 2}`} loading="lazy" className="absolute inset-0 size-full object-cover hover:scale-[1.03] transition" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Fact label="Asking" value={listing.price_label || (listing.price_cents ? formatListingPrice(listing.price_cents, listing.country) : "P.O.A")} />
              <Fact label="Type" value={listing.is_franchise ? "Franchise" : "Business"} />
              <Fact label="Revenue" value={listing.revenue_cents ? formatListingPrice(listing.revenue_cents, listing.country) : "—"} />
              <Fact label="EBITDA" value={listing.ebitda_cents ? formatListingPrice(listing.ebitda_cents, listing.country) : "—"} />
              <Fact label="Employees" value={listing.employees ?? "—"} />
              <Fact label="Established" value={listing.established_year ?? "—"} />
            </div>

            <h2 className="text-xl font-bold mt-8 mb-2">About the business</h2>
            <p className="whitespace-pre-wrap break-words text-foreground/90 leading-relaxed">{listing.description || listing.summary || "No description provided."}</p>
          </article>

          <aside className="lg:sticky lg:top-20 self-start space-y-4">
            {listing.is_confidential && <NdaAccess listingId={listing.id} slug={listing.slug} />}
            {/* Seller / broker card */}
            {sellerName && (
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center gap-3">
                  {seller?.logo_url ? (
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
                    <div className="text-xs text-muted-foreground">{isBroker ? "Business broker" : "Private seller"}</div>
                  </div>
                </div>
                {seller?.bio && <p className="text-sm text-muted-foreground mt-3 line-clamp-3">{seller.bio}</p>}
                <div className="mt-3 space-y-1.5 text-sm">
                  {seller?.phone && (
                    <a href={`tel:${seller.phone}`} className="flex items-center gap-2 text-foreground/80 hover:text-brand">
                      <Phone className="size-4" />{seller.phone}
                    </a>
                  )}
                  {seller?.website && (
                    <a href={seller.website.startsWith("http") ? seller.website : `https://${seller.website}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-foreground/80 hover:text-brand">
                      <Globe className="size-4" />Website
                    </a>
                  )}
                </div>
                {isBroker && seller && (
                  <Link to="/brokers/$id" params={{ id: seller.user_id }} className="mt-3 inline-block text-sm text-brand hover:underline">
                    View all listings by this broker ›
                  </Link>
                )}
              </div>
            )}

            {/* Enquiry */}
            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-bold text-lg">Enquire</h2>
              {sent ? (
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
