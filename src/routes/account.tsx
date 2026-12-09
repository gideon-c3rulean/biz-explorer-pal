import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Check, Building2, Code2, Copy } from "lucide-react";
import { SITE_URL } from "@/lib/seo";
import { removeStorageUrls } from "@/lib/storage-paths";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: "Account settings — Utopia.Broker" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Manage your Utopia.Broker profile, brokerage contact information and account preferences." },
      { property: "og:title", content: "Account settings — Utopia.Broker" },
      { property: "og:description", content: "Manage your Utopia.Broker profile, brokerage contact information and account preferences." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: AccountPage,
});

type AccountType = "buyer" | "private_seller" | "broker";

function AccountPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Old logo files queued for deletion — removed from storage after a
  // successful save, so the public profile never points at a missing file.
  const [pendingRemovals, setPendingRemovals] = useState<string[]>([]);
  const [form, setForm] = useState({
    account_type: "buyer" as AccountType,
    full_name: "",
    company_name: "",
    phone: "",
    website: "",
    bio: "",
    logo_url: "",
  });

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: "/account" } });
  }, [loading, user, nav]);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle().then(({ data }) => {
      if (data) {
        setForm({
          account_type: data.account_type ?? "buyer",
          full_name: data.full_name ?? "",
          company_name: data.company_name ?? "",
          phone: data.phone ?? "",
          website: data.website ?? "",
          bio: data.bio ?? "",
          logo_url: data.logo_url ?? "",
        });
      }
      setReady(true);
    });
  }, [user?.id]);

  async function uploadLogo(file: File | undefined) {
    if (!file || !user) return;
    if (file.size > 5 * 1024 * 1024) { setErr("Logo must be under 5MB."); return; }
    setUploading(true); setErr(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const path = `${user.id}/logo-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("listing-images").upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) { setErr(upErr.message); return; }
      const { data: signed } = await supabase.storage.from("listing-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
      if (signed?.signedUrl) {
        setForm((f) => {
          if (f.logo_url) setPendingRemovals((prev) => [...prev, f.logo_url]);
          return { ...f, logo_url: signed.signedUrl };
        });
      }
    } finally { setUploading(false); }
  }

  function removeLogo() {
    setForm((f) => {
      if (f.logo_url) setPendingRemovals((prev) => [...prev, f.logo_url]);
      return { ...f, logo_url: "" };
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true); setErr(null); setSaved(false);
    const { error } = await supabase.from("profiles").upsert({
      user_id: user.id,
      account_type: form.account_type,
      full_name: form.full_name || null,
      company_name: form.company_name || null,
      phone: form.phone || null,
      website: form.website || null,
      bio: form.bio || null,
      logo_url: form.logo_url || null,
    }, { onConflict: "user_id" });
    setSaving(false);
    if (error) { setErr(error.message); return; }
    if (pendingRemovals.length) {
      removeStorageUrls(pendingRemovals);
      setPendingRemovals([]);
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  if (loading || !user || !ready) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;

  const isBroker = form.account_type === "broker";

  return (
    <div className="min-h-screen bg-muted/30">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold">Account settings</h1>
            <p className="text-sm text-muted-foreground">{user.email}</p>
          </div>
          <Button asChild variant="outline"><Link to="/dashboard">Back to dashboard</Link></Button>
        </div>

        <form onSubmit={save} className="mt-6 grid gap-5 bg-white border border-border rounded-2xl p-6">
          <div>
            <Label>Account type</Label>
            <div className="grid grid-cols-3 gap-2 mt-1.5">
              {([
                { v: "buyer", label: "Buyer" },
                { v: "private_seller", label: "Private seller" },
                { v: "broker", label: "Broker" },
              ] as const).map((opt) => (
                <button type="button" key={opt.v} onClick={() => setForm({ ...form, account_type: opt.v })}
                  className={`h-10 rounded-lg border text-sm font-medium ${form.account_type === opt.v ? "border-brand bg-brand/10 text-brand" : "border-input bg-background hover:border-brand/40"}`}>
                  {opt.label}
                </button>
              ))}
            </div>
            {isBroker && <p className="text-xs text-muted-foreground mt-1.5">Brokers appear in the public <Link to="/brokers" className="text-brand hover:underline">broker directory</Link> with the profile below.</p>}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div><Label htmlFor="a-name">Full name</Label><Input id="a-name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
            <div><Label htmlFor="a-company">{isBroker ? "Company / brokerage" : "Company (optional)"}</Label><Input id="a-company" value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} /></div>
            <div><Label htmlFor="a-phone">Phone</Label><Input id="a-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div><Label htmlFor="a-website">Website</Label><Input id="a-website" placeholder="yourbusiness.com.au" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
          </div>

          <div>
            <Label htmlFor="a-bio">{isBroker ? "About your brokerage" : "Bio (optional)"}</Label>
            <Textarea id="a-bio" rows={4} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })}
              placeholder={isBroker ? "Tell buyers about your experience, specialties and coverage area." : "A short introduction."} />
          </div>

          <div>
            <Label>{isBroker ? "Logo" : "Avatar (optional)"}</Label>
            <div className="flex items-center gap-4 mt-1.5">
              {form.logo_url ? (
                <img src={form.logo_url} alt="" className="size-16 rounded-full object-cover border border-border" />
              ) : (
                <div className="size-16 rounded-full bg-muted grid place-items-center text-muted-foreground"><Building2 className="size-6" /></div>
              )}
              <label className="inline-flex items-center rounded-lg border border-input bg-background px-4 h-10 text-sm font-medium cursor-pointer hover:border-brand hover:text-brand transition">
                {uploading ? "Uploading…" : form.logo_url ? "Replace image" : "Upload image"}
                <input type="file" accept="image/*" className="hidden" disabled={uploading}
                  onChange={(e) => { uploadLogo(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {form.logo_url && <button type="button" onClick={removeLogo} className="text-sm text-destructive hover:underline">Remove</button>}
            </div>
          </div>

          {err && <p className="text-sm text-destructive">{err}</p>}
          <div className="flex items-center gap-3">
            <Button disabled={saving} type="submit" className="bg-brand hover:bg-brand/90 text-brand-foreground">
              {saving ? "Saving…" : "Save profile"}
            </Button>
            {saved && <span className="inline-flex items-center gap-1 text-sm text-green-700"><Check className="size-4" /> Saved</span>}
          </div>
        </form>

        {isBroker && <EmbedCard userId={user.id} />}
      </div>
    </div>
  );
}

function EmbedCard({ userId }: { userId: string }) {
  const [copied, setCopied] = useState(false);
  const snippet = `<iframe src="${SITE_URL}/embed/brokers/${userId}" style="width:100%;min-height:640px;border:0;" title="Our business listings" loading="lazy"></iframe>`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable */ }
  }

  return (
    <div className="mt-6 rounded-2xl border border-border bg-white p-6">
      <div className="flex items-center gap-2">
        <div className="size-9 rounded-full bg-brand/10 text-brand grid place-items-center"><Code2 className="size-4" /></div>
        <div>
          <h2 className="font-bold">Embed your listings on your website</h2>
          <p className="text-xs text-muted-foreground">Your live Utopia.Broker listings, on your own site — always in sync, zero maintenance.</p>
        </div>
      </div>
      <pre className="mt-4 rounded-lg bg-muted/60 border border-border p-3 text-xs overflow-x-auto whitespace-pre-wrap break-all font-mono">{snippet}</pre>
      <div className="mt-3 flex items-center gap-3">
        <Button type="button" variant="outline" onClick={copy} className="gap-1.5">
          {copied ? <><Check className="size-4 text-green-600" /> Copied</> : <><Copy className="size-4" /> Copy snippet</>}
        </Button>
        <a href={`${SITE_URL}/embed/brokers/${userId}`} target="_blank" rel="noreferrer" className="text-sm text-brand hover:underline">Preview ›</a>
      </div>
    </div>
  );
}
