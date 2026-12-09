import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Upload, Check, ExternalLink, Trash2 } from "lucide-react";
import { BRAND_FIELDS, brandSlug, contrastOn, type Brand } from "@/lib/brand";

export const Route = createFileRoute("/branding")({
  head: () => ({
    meta: [
      { title: "Firm branding — white label your deal room" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Set your firm identity, logo and contact details for white-label deal documents and your firm page on Utopia.Broker." },
      { property: "og:title", content: "Firm branding — white label your deal room" },
      { property: "og:description", content: "Set your firm identity, logo and contact details for white-label deal documents and your firm page on Utopia.Broker." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: Branding,
});

type Form = Omit<Brand, "user_id">;

const EMPTY: Form = {
  slug: "",
  firm_name: "",
  tagline: "",
  logo_url: "",
  primary_color: "#48bbed",
  accent_color: "",
  contact_email: "",
  phone: "",
  website: "",
  address: "",
  about: "",
  disclaimer: "",
  published: true,
};

/** Shrink an uploaded logo to a small PNG data URL we can embed in PDFs. */
async function logoToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const maxH = 160;
    const scale = Math.min(1, maxH / img.height, 640 / img.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Branding() {
  const { user, profile, loading } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState<Form>(EMPTY);
  const [exists, setExists] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: "/branding" } });
  }, [loading, user, nav]);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("firm_branding")
      .select(BRAND_FIELDS)
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const { user_id: _u, ...rest } = data as Brand;
          setForm({ ...EMPTY, ...rest });
          setExists(true);
        } else {
          const name = profile?.company_name ?? profile?.full_name ?? "";
          setForm((f) => ({ ...f, firm_name: name, slug: name ? brandSlug(name) : "" }));
        }
        setReady(true);
      });
  }, [user, profile]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr(null);
    try {
      const dataUrl = await logoToDataUrl(file);
      if (dataUrl.length > 900_000) {
        setErr("That logo is too large. Try a simpler PNG or SVG-exported image.");
        return;
      }
      setForm((f) => ({ ...f, logo_url: dataUrl }));
    } catch {
      setErr("That image could not be read. Use a PNG or JPG.");
    }
  }

  async function save() {
    if (!user) return;
    if (!form.firm_name.trim()) {
      setErr("Your firm name is required.");
      return;
    }
    setBusy(true);
    setErr(null);
    setSaved(false);
    const payload = {
      ...form,
      user_id: user.id,
      slug: brandSlug(form.slug || form.firm_name),
      firm_name: form.firm_name.trim(),
    };
    const { error } = await supabase.from("firm_branding").upsert(payload, { onConflict: "user_id" });
    setBusy(false);
    if (error) {
      setErr(error.message.includes("duplicate") ? "That web address is already taken — try another." : error.message);
      return;
    }
    setForm((f) => ({ ...f, slug: payload.slug }));
    setExists(true);
    setSaved(true);
  }

  if (loading || !user || !ready) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const onBrand = contrastOn(form.primary_color);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />
      <main className="flex-1">
        <section className="border-b border-border">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <span className="micro-label text-[color:var(--brand)]">White label</span>
            <h1 className="mt-4 text-3xl md:text-4xl font-medium tracking-tight leading-[1.1]">Your firm, on everything.</h1>
            <p className="mt-4 max-w-2xl text-[15px] text-muted-foreground">
              Set this up once. Every teaser, memorandum, financial model and outreach email you produce carries your
              logo, your colours and your contact details — and nothing else.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 py-10 grid gap-8 lg:grid-cols-[1.15fr_1fr] items-start">
          <div className="space-y-8">
            {err && <p className="border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{err}</p>}
            {saved && (
              <p className="flex items-center gap-2 border border-border bg-secondary/40 p-3 text-sm">
                <Check className="size-4 text-[color:var(--brand)]" /> Branding saved. Documents and your firm page use it from now on.
              </p>
            )}

            <section className="border border-border bg-card">
              <header className="border-b border-border px-5 py-4">
                <p className="micro-label">Identity</p>
                <h2 className="mt-1 text-lg font-medium tracking-tight">Name, logo and colour</h2>
              </header>
              <div className="space-y-5 p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="fname">Firm name</Label>
                    <Input id="fname" value={form.firm_name} onChange={set("firm_name")} className="mt-1.5" placeholder="Harbour & Co Advisory" />
                  </div>
                  <div>
                    <Label htmlFor="slug">Firm page address</Label>
                    <div className="mt-1.5 flex items-center gap-1 text-sm">
                      <span className="text-muted-foreground">/firm/</span>
                      <Input id="slug" value={form.slug} onChange={set("slug")} placeholder="harbour-co" />
                    </div>
                  </div>
                </div>

                <div>
                  <Label htmlFor="tagline">Tagline</Label>
                  <Input id="tagline" value={form.tagline ?? ""} onChange={set("tagline")} className="mt-1.5" placeholder="Lower mid-market M&A, Australia-wide" />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>Logo</Label>
                    <div className="mt-1.5 flex items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 border border-border px-3 py-2 text-sm hover:border-foreground/40">
                        <Upload className="size-4" /> Upload
                        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={onLogo} />
                      </label>
                      {form.logo_url && (
                        <button
                          onClick={() => setForm((f) => ({ ...f, logo_url: "" }))}
                          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <Trash2 className="size-3.5" /> Remove
                        </button>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">PNG or JPG. A wide, transparent logo works best.</p>
                  </div>
                  <div>
                    <Label htmlFor="color">Brand colour</Label>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        id="color"
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(form.primary_color) ? form.primary_color : "#48bbed"}
                        onChange={(e) => setForm((f) => ({ ...f, primary_color: e.target.value }))}
                        className="h-10 w-14 cursor-pointer border border-border bg-transparent"
                      />
                      <Input value={form.primary_color} onChange={set("primary_color")} className="font-mono" />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="border border-border bg-card">
              <header className="border-b border-border px-5 py-4">
                <p className="micro-label">Contact</p>
                <h2 className="mt-1 text-lg font-medium tracking-tight">What buyers see</h2>
              </header>
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" value={form.contact_email ?? ""} onChange={set("contact_email")} className="mt-1.5" />
                </div>
                <div>
                  <Label htmlFor="phone">Phone</Label>
                  <Input id="phone" value={form.phone ?? ""} onChange={set("phone")} className="mt-1.5" />
                </div>
                <div>
                  <Label htmlFor="website">Website</Label>
                  <Input id="website" value={form.website ?? ""} onChange={set("website")} className="mt-1.5" placeholder="harbourco.com" />
                </div>
                <div>
                  <Label htmlFor="address">Address</Label>
                  <Input id="address" value={form.address ?? ""} onChange={set("address")} className="mt-1.5" />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="about">About your firm</Label>
                  <Textarea id="about" rows={4} value={form.about ?? ""} onChange={set("about")} className="mt-1.5" />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="disclaimer">Document disclaimer</Label>
                  <Textarea id="disclaimer" rows={3} value={form.disclaimer ?? ""} onChange={set("disclaimer")} className="mt-1.5" placeholder="This document is provided for information purposes only…" />
                </div>
              </div>
            </section>

            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={save} disabled={busy} className="h-11 px-6">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                Save branding
              </Button>
              {exists && form.slug && (
                <Link to="/firm/$slug" params={{ slug: form.slug }} className="inline-flex items-center gap-1.5 text-sm underline underline-offset-4">
                  View your firm page <ExternalLink className="size-3.5" />
                </Link>
              )}
            </div>
          </div>

          {/* Live preview */}
          <aside className="lg:sticky lg:top-24 space-y-4">
            <p className="micro-label">Live preview</p>
            <div className="border border-border bg-card overflow-hidden">
              <div className="p-6" style={{ background: "#181a1c" }}>
                {form.logo_url ? (
                  <img src={form.logo_url} alt="" className="h-9 w-auto object-contain" />
                ) : (
                  <p className="text-[11px] tracking-[0.2em] text-white/80">{(form.firm_name || "YOUR FIRM").toUpperCase()}</p>
                )}
                <div className="mt-4 h-[3px] w-12" style={{ background: form.primary_color }} />
                <p className="mt-6 text-2xl text-white">Information Memorandum</p>
                <p className="mt-2 text-sm text-white/70">Harbour City Commercial Cleaning</p>
                <p className="mt-1 text-xs" style={{ color: form.primary_color }}>Cleaning services · Sydney, AU</p>
                <p className="mt-8 text-[11px] leading-5 text-white/50">
                  {form.firm_name ? `Prepared by ${form.firm_name}` : "Prepared by your firm"}
                  <br />
                  {[form.contact_email, form.phone, form.website].filter(Boolean).join("  ·  ")}
                  <br />
                  Strictly private and confidential
                </p>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
                <span className="text-xs text-muted-foreground">Cover of every PDF you export</span>
                <span className="px-2 py-1 text-[10px] tracking-[0.14em]" style={{ background: form.primary_color, color: onBrand }}>
                  {(form.firm_name || "YOUR FIRM").toUpperCase().slice(0, 18)}
                </span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Your firm page lives at <span className="text-foreground">/firm/{form.slug || "your-firm"}</span> — share it with buyers and it shows only your brand.
            </p>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
