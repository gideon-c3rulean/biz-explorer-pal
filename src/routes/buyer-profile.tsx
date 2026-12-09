import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { INDUSTRIES } from "@/lib/plans";
import { COUNTRIES } from "@/lib/geo";
import { Check } from "lucide-react";

export const Route = createFileRoute("/buyer-profile")({
  head: () => ({
    meta: [
      { title: "Acquisition criteria — Utopia.Broker" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:title", content: "Acquisition criteria — Utopia.Broker" },
      { property: "og:description", content: "Set acquisition criteria and discover relevant business opportunities on Utopia.Broker." },
      { name: "description", content: "Tell us what you want to acquire and get matched with off-market and listed deals as soon as they arrive." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: BuyerProfile,
});

const BUYER_TYPES = [
  { value: "private", label: "Private buyer" },
  { value: "strategic", label: "Strategic acquirer" },
  { value: "pe", label: "PE / search fund" },
  { value: "family_office", label: "Family office" },
];

function BuyerProfile() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [id, setId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState({
    label: "My acquisition criteria",
    buyer_type: "private",
    industries: [] as string[],
    countries: [] as string[],
    min_price: "",
    max_price: "",
    min_ebitda: "",
    notes: "",
    active: true,
  });

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: "/buyer-profile" } });
  }, [loading, user, nav]);

  useEffect(() => {
    if (!user) return;
    (supabase as any)
      .from("buyer_criteria")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle()
      .then(({ data }: { data: any }) => {
        if (!data) return;
        setId(data.id);
        setForm({
          label: data.label ?? "My acquisition criteria",
          buyer_type: data.buyer_type ?? "private",
          industries: data.industries ?? [],
          countries: data.countries ?? [],
          min_price: data.min_price_cents ? String(data.min_price_cents / 100) : "",
          max_price: data.max_price_cents ? String(data.max_price_cents / 100) : "",
          min_ebitda: data.min_ebitda_cents ? String(data.min_ebitda_cents / 100) : "",
          notes: data.notes ?? "",
          active: data.active ?? true,
        });
      });
  }, [user?.id]);

  function toggle(key: "industries" | "countries", value: string) {
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value],
    }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setErr(null);
    const cents = (v: string) => (v.trim() === "" ? null : Math.round(Number(v) * 100));
    const payload = {
      user_id: user.id,
      label: form.label.trim() || "My acquisition criteria",
      buyer_type: form.buyer_type,
      industries: form.industries,
      countries: form.countries,
      min_price_cents: cents(form.min_price),
      max_price_cents: cents(form.max_price),
      min_ebitda_cents: cents(form.min_ebitda),
      notes: form.notes.trim() || null,
      active: form.active,
      contact_email: user.email ?? null,
      updated_at: new Date().toISOString(),
    };
    const q = id
      ? (supabase as any).from("buyer_criteria").update(payload).eq("id", id)
      : (supabase as any).from("buyer_criteria").insert(payload).select("id").single();
    const { data, error } = await q;
    setSaving(false);
    if (error) { setErr(error.message); return; }
    if (!id && data?.id) setId(data.id);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <span className="micro-label text-[color:var(--brand)]">Buyer</span>
        <h1 className="mt-3 text-3xl md:text-4xl font-medium tracking-tight">Your acquisition criteria</h1>
        <p className="mt-3 text-muted-foreground text-[15px]">
          Tell us what you're looking for. Brokers see you as a match the moment a deal fits — and can send it straight to you.
        </p>

        <form onSubmit={save} className="mt-8 space-y-6 border border-border bg-card p-6">
          <div>
            <Label htmlFor="label">Name this search</Label>
            <Input id="label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} className="mt-2" />
          </div>

          <div>
            <Label htmlFor="buyer_type">Buyer type</Label>
            <select
              id="buyer_type"
              value={form.buyer_type}
              onChange={(e) => setForm({ ...form, buyer_type: e.target.value })}
              className="mt-2 w-full h-11 border border-border bg-background px-3 text-[15px] outline-none"
            >
              {BUYER_TYPES.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
            </select>
          </div>

          <fieldset>
            <legend className="micro-label">Industries</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {INDUSTRIES.map((i) => (
                <button type="button" key={i} onClick={() => toggle("industries", i)}
                  className={`border px-3 py-1.5 text-sm transition ${form.industries.includes(i) ? "border-foreground bg-foreground text-background" : "border-border hover:border-foreground/40"}`}>
                  {i}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Leave empty for any industry.</p>
          </fieldset>

          <fieldset>
            <legend className="micro-label">Markets</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {COUNTRIES.map((c) => (
                <button type="button" key={c.code} onClick={() => toggle("countries", c.code)}
                  className={`border px-3 py-1.5 text-sm transition ${form.countries.includes(c.code) ? "border-foreground bg-foreground text-background" : "border-border hover:border-foreground/40"}`}>
                  {c.name}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Leave empty for anywhere.</p>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="min_price">Min price</Label>
              <Input id="min_price" inputMode="numeric" value={form.min_price} onChange={(e) => setForm({ ...form, min_price: e.target.value })} className="mt-2" placeholder="500000" />
            </div>
            <div>
              <Label htmlFor="max_price">Max price</Label>
              <Input id="max_price" inputMode="numeric" value={form.max_price} onChange={(e) => setForm({ ...form, max_price: e.target.value })} className="mt-2" placeholder="5000000" />
            </div>
            <div>
              <Label htmlFor="min_ebitda">Min EBITDA</Label>
              <Input id="min_ebitda" inputMode="numeric" value={form.min_ebitda} onChange={(e) => setForm({ ...form, min_ebitda: e.target.value })} className="mt-2" placeholder="200000" />
            </div>
          </div>

          <div>
            <Label htmlFor="notes">Anything else</Label>
            <Textarea id="notes" rows={4} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-2"
              placeholder="Management in place, recurring revenue, no retail, happy to relocate…" />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Show me to brokers as an active buyer
          </label>

          {err && <p className="text-sm text-destructive">{err}</p>}

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save criteria"}</Button>
            {saved && <span className="flex items-center gap-1.5 text-sm text-[color:var(--brand)]"><Check className="size-4" /> Saved</span>}
          </div>
        </form>
      </main>
    </div>
  );
}
