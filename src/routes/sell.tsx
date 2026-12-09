import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { INDUSTRIES } from "@/lib/plans";
import { COUNTRIES, DEFAULT_COUNTRY_CODE, getCountry, toStoredAmount } from "@/lib/geo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { scoreListing } from "@/lib/listing-score";
import { removeStorageUrls } from "@/lib/storage-paths";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";
import { Radar } from "lucide-react";

export const Route = createFileRoute("/sell")({
  head: () => {
    const title = "List your business for sale — Utopia.Broker";
    const description = "Publish a business-for-sale listing on Utopia.Broker in minutes. Reach thousands of Australian buyers with photos, pricing and full details.";
    const url = "https://utopia.broker/sell";
    return {
      meta: [
        { title },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        ...ogLocaleMeta(),
      ],
      links: [{ rel: "canonical", href: url }, ...hreflangLinks("/sell")],
    };
  },
  component: SellPage,
});

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80) + "-" + Math.random().toString(36).slice(2, 6);
}

function SellPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [credits, setCredits] = useState({ standard: 0, boosted: 0 });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [images, setImages] = useState<string[]>([]);

  const unlimited = !!user?.email?.toLowerCase().endsWith("@utopiacapfin.com");

  const [form, setForm] = useState({
    title: "", summary: "", description: "", industry: INDUSTRIES[0],
    country: DEFAULT_COUNTRY_CODE,
    price_label: "", price_cents: "", location_city: "", location_state: getCountry(DEFAULT_COUNTRY_CODE).regions[0],
    is_franchise: false, boosted: false,
    is_confidential: false, confidential_details: "",
  });
  const country = getCountry(form.country);

  // When the country changes, reset the region to that country's first option.
  function setCountry(code: string) {
    setForm((f) => ({ ...f, country: code, location_state: getCountry(code).regions[0] }));
  }

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signup", redirect: "/sell" } });
  }, [loading, user, nav]);

  useEffect(() => {
    if (!user) return;
    supabase.from("ad_credits").select("*").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => setCredits({ standard: data?.standard_remaining ?? 0, boosted: data?.boosted_remaining ?? 0 }));
  }, [user?.id]);

  // Buyer demand for the chosen segment — silently absent if the RPC isn't deployed.
  const [demandCount, setDemandCount] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    supabase.rpc("get_buyer_demand", { p_industry: form.industry, p_state: form.location_state }).then(
      ({ data, error }) => {
        if (cancelled || error || !data || typeof data !== "object") return;
        setDemandCount(Number((data as Record<string, unknown>).matching ?? 0));
      },
      () => {},
    );
    return () => { cancelled = true; };
  }, [form.industry, form.location_state]);

  // Live quality score as the listing is composed.
  const quality = useMemo(() => scoreListing({
    title: form.title,
    summary: form.summary,
    description: form.description,
    images,
    image_url: images[0] ?? null,
    price_label: form.price_label,
    price_cents: form.price_cents ? toStoredAmount(parseFloat(form.price_cents), form.country) || null : null,
    location_city: form.location_city,
    // revenue/EBITDA/employees/established aren't captured on this form yet —
    // exclude them from the live meter so a complete form can reach 100.
    revenue_cents: 1,
    ebitda_cents: 1,
    employees: 1,
    established_year: 1,
  }), [form, images]);

  async function handleFiles(files: FileList | null) {
    if (!files || !user) return;
    setUploading(true); setErr(null);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        if (file.size > 10 * 1024 * 1024) { setErr(`"${file.name}" is larger than 10MB.`); continue; }
        const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
        const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from("listing-images").upload(path, file, { contentType: file.type, upsert: false });
        if (upErr) { setErr(upErr.message); continue; }
        const { data: signed } = await supabase.storage.from("listing-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
        if (signed?.signedUrl) uploaded.push(signed.signedUrl);
      }
      setImages((prev) => [...prev, ...uploaded]);
    } finally { setUploading(false); }
  }

  function removeImage(idx: number) {
    const url = images[idx];
    setImages((prev) => prev.filter((_, i) => i !== idx));
    // The listing isn't published yet, so the file can be deleted right away.
    if (url) removeStorageUrls([url]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!unlimited) {
      if (credits.standard < 1) { setErr("You need at least 1 standard credit. Visit Pricing."); return; }
      if (form.boosted && credits.boosted < 1) { setErr("You don't have a boosted credit available."); return; }
    }
    setBusy(true); setErr(null);

    const slug = slugify(form.title);
    const { data: newId, error: rpcErr } = await supabase.rpc("create_listing_with_credit", {
      p_title: form.title,
      p_slug: slug,
      p_summary: form.summary,
      p_description: form.description,
      p_industry: form.industry,
      p_price_label: form.price_label || (null as unknown as string),
      p_price_cents: (form.price_cents ? toStoredAmount(parseFloat(form.price_cents), form.country) : null) as unknown as number,
      p_location_city: form.location_city || (null as unknown as string),
      p_location_state: form.location_state,
      p_image_url: images[0] || (null as unknown as string),
      p_is_franchise: form.is_franchise,
      p_boosted: form.boosted,
      p_images: images,
    } as any);
    if (rpcErr) { setBusy(false); setErr(rpcErr.message); return; }
    // The RPC defaults new listings to AU; persist a different market separately.
    // Swallow schema-cache errors so it still works before the country migration.
    if (form.country !== DEFAULT_COUNTRY_CODE && newId) {
      await (supabase as any).from("listings").update({ country: form.country }).eq("id", newId as unknown as string)
        .then((r: unknown) => r, () => ({}));
    }
    if (form.is_confidential && newId) {
      // Flag the listing and store the gated payload; RLS restricts both to the owner.
      await supabase.from("listings").update({ is_confidential: true }).eq("id", newId as unknown as string);
      await supabase.from("listing_confidential").upsert({
        listing_id: newId as unknown as string,
        details: form.confidential_details || null,
      }, { onConflict: "listing_id" });
    }
    setBusy(false);
    nav({ to: "/listings/$slug", params: { slug } });
  }

  if (loading || !user) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;

  return (
    <div className="min-h-screen bg-muted/30">
      <SiteHeader />

      <div className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">Post a listing</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {unlimited ? (
            <>Standard credits: <b>∞</b> · Boosted credits: <b>∞</b> <span className="ml-1 text-brand">(Utopia Capital Finance account)</span></>
          ) : (
            <>Standard credits: <b>{credits.standard}</b> · Boosted credits: <b>{credits.boosted}</b> ·{" "}
              <Link to="/pricing" className="text-brand hover:underline">Buy more</Link></>
          )}
        </p>

        {demandCount != null && demandCount > 0 && (
          <div className="mt-4 rounded-xl border border-brand/30 bg-brand/5 p-3 flex items-center gap-2.5 text-sm">
            <Radar className="size-4 text-brand shrink-0" />
            <span>
              <b>{demandCount} buyer{demandCount === 1 ? " has" : "s have"} live alerts</b> matching {form.industry} in {form.location_state} right now — they'll be notified when this listing goes live.
            </span>
          </div>
        )}

        <form onSubmit={submit} className="mt-6 grid gap-4 bg-white border border-border rounded-2xl p-6">
          <Field label="Title"><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Headline summary"><Input required maxLength={200} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field>
          <Field label="Full description"><Textarea required rows={6} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Country">
              <select className="h-10 rounded-lg border border-input bg-background px-3" value={form.country} onChange={(e) => setCountry(e.target.value)}>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Industry">
              <select className="h-10 rounded-lg border border-input bg-background px-3" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })}>
                {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
              </select>
            </Field>
            <Field label={country.regionLabel}>
              <select className="h-10 rounded-lg border border-input bg-background px-3" value={form.location_state} onChange={(e) => setForm({ ...form, location_state: e.target.value })}>
                {country.regions.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="City / suburb"><Input value={form.location_city} onChange={(e) => setForm({ ...form, location_city: e.target.value })} /></Field>
            <Field label="Price label (e.g. P.O.A or + SAV)"><Input value={form.price_label} onChange={(e) => setForm({ ...form, price_label: e.target.value })} /></Field>
            <Field label={`Numeric price (${country.currency}, optional)`}><Input type="number" min="0" value={form.price_cents} onChange={(e) => setForm({ ...form, price_cents: e.target.value })} /></Field>
          </div>

          <Field label={`Photos${images.length ? ` (${images.length})` : ""}`}>
            <div className="grid gap-3">
              {images.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {images.map((url, i) => (
                    <div key={url} className="relative aspect-[4/3] rounded-lg overflow-hidden border border-border bg-muted group">
                      <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
                      {i === 0 && <span className="absolute top-1 left-1 text-[10px] font-semibold bg-brand text-brand-foreground rounded-full px-2 py-0.5">Cover</span>}
                      <button type="button" onClick={() => removeImage(i)} aria-label="Remove photo" title="Remove photo"
                        className="absolute top-1 right-1 size-6 rounded-full bg-black/60 text-white text-sm leading-none grid place-items-center shadow-sm hover:bg-red-600 focus-visible:bg-red-600 transition">×</button>
                    </div>
                  ))}
                </div>
              )}
              <label className="flex flex-col items-center justify-center gap-1 border-2 border-dashed border-border rounded-xl px-4 py-6 text-sm text-muted-foreground hover:border-brand hover:text-brand cursor-pointer transition">
                <span className="font-semibold">{uploading ? "Uploading…" : "Click to upload photos"}</span>
                <span className="text-xs">JPG / PNG / WEBP · up to 10MB each · multiple allowed</span>
                <input type="file" accept="image/*" multiple className="hidden"
                  onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} disabled={uploading} />
              </label>
              <p className="text-xs text-muted-foreground">First photo is used as the cover image.</p>
            </div>
          </Field>

          <div className="flex items-center gap-6 flex-wrap">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_franchise} onChange={(e) => setForm({ ...form, is_franchise: e.target.checked })} />
              This is a franchise opportunity
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.boosted} onChange={(e) => setForm({ ...form, boosted: e.target.checked })} disabled={!unlimited && credits.boosted < 1} />
              Boost this listing {!unlimited && credits.boosted < 1 && <span className="text-xs text-muted-foreground">(no boost credits)</span>}
            </label>
          </div>

          {/* Confidential sale */}
          <div className="rounded-xl border border-border bg-muted/40 p-4">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={form.is_confidential} onChange={(e) => setForm({ ...form, is_confidential: e.target.checked })} />
              🔒 Confidential sale (NDA-gated)
            </label>
            <p className="text-xs text-muted-foreground mt-1">
              Write the fields above as a blind profile (no business name or exact address). Buyers must accept a
              confidentiality undertaking and be approved by you before seeing the details below.
            </p>
            {form.is_confidential && (
              <div className="mt-3 grid gap-1.5">
                <Label htmlFor="conf-details">Confidential details (NDA-approved buyers only)</Label>
                <Textarea id="conf-details" rows={4} value={form.confidential_details}
                  onChange={(e) => setForm({ ...form, confidential_details: e.target.value })}
                  placeholder="Business name, exact address, lease specifics, detailed financials…" />
              </div>
            )}
          </div>


          {/* Live listing quality meter */}
          <div className="rounded-xl border border-border bg-muted/40 p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">Listing quality</span>
              <span className={`font-bold ${quality.score >= 85 ? "text-green-700" : quality.score >= 65 ? "text-brand" : "text-amber-600"}`}>
                {quality.score}/100 · Grade {quality.grade}
              </span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-border overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${quality.score}%`, background: quality.score >= 85 ? "#15803d" : "#1f83b8" }}
              />
            </div>
            {quality.tips.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                {quality.tips.slice(0, 3).map((t) => <li key={t}>💡 {t}</li>)}
              </ul>
            )}
          </div>

          {err && <p className="text-sm text-destructive">{err}</p>}
          <Button disabled={busy} type="submit" className="bg-brand hover:bg-brand/90 text-brand-foreground">
            {busy ? "Publishing…" : "Publish listing"}
          </Button>
        </form>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
