import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { INDUSTRIES } from "@/lib/plans";
import { COUNTRIES, DEFAULT_COUNTRY_CODE, getCountry, toMajorAmount, toStoredAmount } from "@/lib/geo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { scoreListing } from "@/lib/listing-score";
import { removeStorageUrls } from "@/lib/storage-paths";
import { Check, ExternalLink } from "lucide-react";

export const Route = createFileRoute("/edit/$id")({
  head: () => ({
    meta: [
      { title: "Edit listing — Utopia.Broker" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Review and edit your business listing before publishing through Utopia.Broker." },
      { property: "og:title", content: "Edit listing — Utopia.Broker" },
      { property: "og:description", content: "Review and edit your business listing before publishing through Utopia.Broker." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: EditListing,
});

type Form = {
  title: string; summary: string; description: string; industry: string;
  country: string;
  price_label: string; price_dollars: string;
  revenue_dollars: string; ebitda_dollars: string; employees: string; established_year: string;
  location_city: string; location_state: string;
  is_franchise: boolean;
  is_confidential: boolean;
  confidential_details: string;
};

// Amounts are stored in the listing country's minor units; convert to/from the
// major units shown in the form using that country's divisor.
const toMajorStr = (stored: number | null | undefined, countryCode: string) =>
  stored ? String(Math.round(toMajorAmount(stored, countryCode))) : "";
const toStored = (major: string, countryCode: string) => {
  const n = toStoredAmount(parseFloat(major), countryCode);
  return Number.isFinite(n) && n > 0 ? n : null;
};

function EditListing() {
  const { id } = Route.useParams();
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [notFoundErr, setNotFoundErr] = useState(false);
  const [listing, setListing] = useState<any | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [images, setImages] = useState<string[]>([]);
  // Files whose removal is pending — deleted from storage only after a
  // successful save, so the live listing never points at a missing file.
  const [pendingRemovals, setPendingRemovals] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: `/edit/${id}` } });
  }, [loading, user, nav, id]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase.from("listings").select("*").eq("id", id).eq("owner_id", user.id).maybeSingle();
      if (!data) { setNotFoundErr(true); return; }
      // Owner-readable confidential payload; absent when table/migration missing.
      const { data: conf } = await supabase.from("listing_confidential").select("details").eq("listing_id", data.id).maybeSingle()
        .then((r) => r, () => ({ data: null }));
      setListing(data);
      setImages(data.images?.length ? data.images : data.image_url ? [data.image_url] : []);
      const cc = (data as { country?: string }).country ?? DEFAULT_COUNTRY_CODE;
      setForm({
        title: data.title ?? "",
        summary: data.summary ?? "",
        description: data.description ?? "",
        industry: data.industry ?? INDUSTRIES[0],
        country: cc,
        price_label: data.price_label ?? "",
        price_dollars: toMajorStr(data.price_cents, cc),
        revenue_dollars: toMajorStr(data.revenue_cents, cc),
        ebitda_dollars: toMajorStr(data.ebitda_cents, cc),
        employees: data.employees != null ? String(data.employees) : "",
        established_year: data.established_year != null ? String(data.established_year) : "",
        location_city: data.location_city ?? "",
        location_state: data.location_state ?? getCountry(cc).regions[0],
        is_franchise: !!data.is_franchise,
        is_confidential: !!data.is_confidential,
        confidential_details: conf?.details ?? "",
      });
    })();
  }, [user?.id, id]);

  const quality = useMemo(() => form ? scoreListing({
    title: form.title, summary: form.summary, description: form.description,
    images, image_url: images[0] ?? null,
    price_label: form.price_label, price_cents: toStored(form.price_dollars, form.country),
    revenue_cents: toStored(form.revenue_dollars, form.country), ebitda_cents: toStored(form.ebitda_dollars, form.country),
    employees: form.employees ? Number(form.employees) : null,
    established_year: form.established_year ? Number(form.established_year) : null,
    location_city: form.location_city,
  }) : null, [form, images]);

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
    if (url) setPendingRemovals((prev) => [...prev, url]);
  }

  // PostgREST raises PGRST204 ("… in the schema cache") when a column or
  // table from a not-yet-applied migration is referenced.
  const isSchemaCacheError = (e: { code?: string; message: string }) =>
    e.code === "PGRST204" || /schema cache/i.test(e.message);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !form || !listing) return;
    setSaving(true); setErr(null); setNote(null); setSaved(false);
    const base = {
      title: form.title,
      summary: form.summary || null,
      description: form.description || null,
      industry: form.industry,
      price_label: form.price_label || null,
      price_cents: toStored(form.price_dollars, form.country),
      revenue_cents: toStored(form.revenue_dollars, form.country),
      ebitda_cents: toStored(form.ebitda_dollars, form.country),
      employees: form.employees ? Number(form.employees) : null,
      established_year: form.established_year ? Number(form.established_year) : null,
      location_city: form.location_city || null,
      location_state: form.location_state,
      is_franchise: form.is_franchise,
      image_url: images[0] ?? null,
      images,
    };
    // Columns from later migrations — dropped on the retry if the server's
    // schema is behind, so the core save always succeeds.
    const optional = { is_confidential: form.is_confidential, country: form.country };

    let optionalPending = false;
    let { error } = await (supabase as any).from("listings").update({ ...base, ...optional }).eq("id", listing.id);
    if (error && isSchemaCacheError(error)) {
      optionalPending = true;
      ({ error } = await supabase.from("listings").update(base).eq("id", listing.id));
    }
    if (error) { setSaving(false); setErr(error.message); return; }
    let confPending = optionalPending;

    if (!confPending && (form.is_confidential || form.confidential_details)) {
      const { error: confErr } = await supabase.from("listing_confidential").upsert({
        listing_id: listing.id,
        details: form.confidential_details || null,
      }, { onConflict: "listing_id" });
      if (confErr) {
        if (isSchemaCacheError(confErr) || /listing_confidential/.test(confErr.message)) confPending = true;
        else { setSaving(false); setErr(confErr.message); return; }
      }
    }
    if (optionalPending && (form.is_confidential || form.confidential_details || form.country !== DEFAULT_COUNTRY_CODE)) {
      setNote("Saved — but some newer fields (confidential sale / country) aren't enabled on the server yet (database migrations pending), so those weren't stored.");
    }
    // The listing no longer references the removed photos — safe to delete.
    if (pendingRemovals.length) {
      removeStorageUrls(pendingRemovals);
      setPendingRemovals([]);
    }
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  if (loading || !user) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;
  if (notFoundErr) return (
    <div className="min-h-screen bg-muted/30">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-muted-foreground">
        Listing not found or you don't have permission to edit it.{" "}
        <Link to="/dashboard" className="text-brand hover:underline">Back to dashboard</Link>
      </div>
    </div>
  );
  if (!form || !listing) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;

  const f = form; // non-null within render
  const country = getCountry(f.country);
  const changeCountry = (code: string) =>
    setForm({ ...f, country: code, location_state: getCountry(code).regions[0] });

  return (
    <div className="min-h-screen bg-muted/30">
      <SiteHeader />

      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Edit listing</h1>
            <p className="text-sm text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
              <span className={`px-2 py-0.5 rounded-full text-xs ${listing.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>{listing.status}</span>
              {listing.status === "active" && (
                <Link to="/listings/$slug" params={{ slug: listing.slug }} className="text-brand hover:underline">View live ›</Link>
              )}
              {listing.source_url && (
                <a href={listing.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted-foreground hover:text-brand">
                  <ExternalLink className="size-3" /> Imported source
                </a>
              )}
            </p>
          </div>
          <Button asChild variant="outline"><Link to="/dashboard">Back to dashboard</Link></Button>
        </div>

        <form onSubmit={save} className="mt-6 grid gap-4 bg-white border border-border rounded-2xl p-6">
          <Field label="Title"><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Headline summary"><Input maxLength={200} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field>
          <Field label="Full description"><Textarea rows={8} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Country">
              <select className="h-10 rounded-lg border border-input bg-background px-3" value={f.country} onChange={(e) => changeCountry(e.target.value)}>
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
            <Field label={`Numeric price (${country.currency})`}><Input type="number" min="0" value={form.price_dollars} onChange={(e) => setForm({ ...form, price_dollars: e.target.value })} /></Field>
          </div>

          <h2 className="font-semibold text-sm mt-2 -mb-1">Financials & profile <span className="font-normal text-muted-foreground">(lift your quality score — buyers filter on these)</span></h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={`Annual revenue (${country.currency})`}><Input type="number" min="0" value={form.revenue_dollars} onChange={(e) => setForm({ ...form, revenue_dollars: e.target.value })} /></Field>
            <Field label={`EBITDA / owner's earnings (${country.currency})`}><Input type="number" min="0" value={form.ebitda_dollars} onChange={(e) => setForm({ ...form, ebitda_dollars: e.target.value })} /></Field>
            <Field label="Employees"><Input type="number" min="0" value={form.employees} onChange={(e) => setForm({ ...form, employees: e.target.value })} /></Field>
            <Field label="Year established"><Input type="number" min="1800" max="2100" value={form.established_year} onChange={(e) => setForm({ ...form, established_year: e.target.value })} /></Field>
          </div>

          <Field label={`Photos${images.length ? ` (${images.length})` : ""}`}>
            <div className="grid gap-3">
              {images.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {images.map((url, i) => (
                    <div key={`${url}-${i}`} className="relative aspect-[4/3] rounded-lg overflow-hidden border border-border bg-muted group">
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
                <span className="text-xs">JPG / PNG / WEBP · up to 10MB each</span>
                <input type="file" accept="image/*" multiple className="hidden"
                  onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} disabled={uploading} />
              </label>
            </div>
          </Field>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.is_franchise} onChange={(e) => setForm({ ...form, is_franchise: e.target.checked })} />
            This is a franchise opportunity
          </label>

          {/* Confidential sale */}
          <div className="rounded-xl border border-border bg-muted/40 p-4">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={form.is_confidential} onChange={(e) => setForm({ ...form, is_confidential: e.target.checked })} />
              🔒 Confidential sale (NDA-gated)
            </label>
            <p className="text-xs text-muted-foreground mt-1">
              Keep the public listing a blind profile. Buyers must accept a confidentiality undertaking and be approved by you before they see the section below.
            </p>
            {form.is_confidential && (
              <div className="mt-3">
                <Label htmlFor="conf-details">Confidential details (NDA-approved buyers only)</Label>
                <Textarea id="conf-details" rows={5} value={form.confidential_details}
                  onChange={(e) => setForm({ ...form, confidential_details: e.target.value })}
                  placeholder="Business name, exact address, landlord/lease specifics, staff details, detailed financials…" />
              </div>
            )}
          </div>

          {quality && (
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold">Listing quality</span>
                <span className={`font-bold ${quality.score >= 85 ? "text-green-700" : quality.score >= 65 ? "text-brand" : "text-amber-600"}`}>
                  {quality.score}/100 · Grade {quality.grade}
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-border overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${quality.score}%`, background: quality.score >= 85 ? "#15803d" : "#1f83b8" }} />
              </div>
              {quality.tips.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                  {quality.tips.slice(0, 3).map((t) => <li key={t}>💡 {t}</li>)}
                </ul>
              )}
            </div>
          )}

          {err && <p className="text-sm text-destructive">{err}</p>}
          {note && <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{note}</p>}
          <div className="flex items-center gap-3">
            <Button disabled={saving} type="submit" className="bg-brand hover:bg-brand/90 text-brand-foreground">
              {saving ? "Saving…" : "Save changes"}
            </Button>
            {saved && <span className="inline-flex items-center gap-1 text-sm text-green-700"><Check className="size-4" /> Saved</span>}
            {listing.status === "draft" && (
              <span className="text-xs text-muted-foreground">This is a draft — activate it from the dashboard when it's ready.</span>
            )}
          </div>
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
