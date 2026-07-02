import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { INDUSTRIES, STATES } from "@/lib/plans";

export const Route = createFileRoute("/sell")({ component: SellPage });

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
    price_label: "", price_cents: "", location_city: "", location_state: "NSW",
    is_franchise: false, boosted: false,
  });

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signup", redirect: "/sell" } });
  }, [loading, user, nav]);

  useEffect(() => {
    if (!user) return;
    supabase.from("ad_credits").select("*").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => setCredits({ standard: data?.standard_remaining ?? 0, boosted: data?.boosted_remaining ?? 0 }));
  }, [user?.id]);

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
    setImages((prev) => prev.filter((_, i) => i !== idx));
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
    const { error: rpcErr } = await supabase.rpc("create_listing_with_credit", {
      p_title: form.title,
      p_slug: slug,
      p_summary: form.summary,
      p_description: form.description,
      p_industry: form.industry,
      p_price_label: form.price_label || (null as unknown as string),
      p_price_cents: (form.price_cents ? Math.round(parseFloat(form.price_cents) * 100) : null) as unknown as number,
      p_location_city: form.location_city || (null as unknown as string),
      p_location_state: form.location_state,
      p_image_url: images[0] || (null as unknown as string),
      p_is_franchise: form.is_franchise,
      p_boosted: form.boosted,
      p_images: images,
    } as any);
    setBusy(false);
    if (rpcErr) { setErr(rpcErr.message); return; }
    nav({ to: "/listings/$slug", params: { slug } });
  }

  if (loading || !user) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 h-14 flex items-center justify-between">
          <Link to="/" className="font-bold text-navy">Utopia<span className="text-brand">.Broker</span></Link>
          <Link to="/dashboard" className="text-sm text-brand hover:underline">Dashboard</Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">Post a listing</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Standard credits: <b>{credits.standard}</b> · Boosted credits: <b>{credits.boosted}</b> ·{" "}
          <Link to="/pricing" className="text-brand hover:underline">Buy more</Link>
        </p>

        <form onSubmit={submit} className="mt-6 grid gap-4 bg-white border border-border rounded-2xl p-6">
          <Field label="Title"><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Headline summary"><Input required maxLength={200} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field>
          <Field label="Full description"><Textarea required rows={6} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Industry">
              <select className="h-10 rounded-lg border border-input bg-background px-3" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })}>
                {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
              </select>
            </Field>
            <Field label="State">
              <select className="h-10 rounded-lg border border-input bg-background px-3" value={form.location_state} onChange={(e) => setForm({ ...form, location_state: e.target.value })}>
                {STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="City / suburb"><Input value={form.location_city} onChange={(e) => setForm({ ...form, location_city: e.target.value })} /></Field>
            <Field label="Price label (e.g. P.O.A or $290,000 + SAV)"><Input value={form.price_label} onChange={(e) => setForm({ ...form, price_label: e.target.value })} /></Field>
            <Field label="Numeric price (AUD, optional)"><Input type="number" min="0" value={form.price_cents} onChange={(e) => setForm({ ...form, price_cents: e.target.value })} /></Field>
            <Field label="Image URL (optional)"><Input value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} /></Field>
          </div>

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_franchise} onChange={(e) => setForm({ ...form, is_franchise: e.target.checked })} />
              This is a franchise opportunity
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.boosted} onChange={(e) => setForm({ ...form, boosted: e.target.checked })} disabled={credits.boosted < 1} />
              Boost this listing {credits.boosted < 1 && <span className="text-xs text-muted-foreground">(no boost credits)</span>}
            </label>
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
