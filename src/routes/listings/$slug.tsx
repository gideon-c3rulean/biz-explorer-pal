import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatAud } from "@/lib/plans";
import { useAuth } from "@/hooks/use-auth";
import { MapPin, Briefcase, Heart } from "lucide-react";

export const Route = createFileRoute("/listings/$slug")({
  loader: async ({ params }) => {
    const { data, error } = await supabase.from("listings").select("*").eq("slug", params.slug).eq("status", "active").maybeSingle();
    if (error || !data) throw notFound();
    return { listing: data };
  },
  component: ListingDetail,
});

function ListingDetail() {
  const { listing } = Route.useLoaderData();
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("I'd like more information about this business.");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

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

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 h-14 flex items-center justify-between">
          <Link to="/" className="font-bold text-navy">Utopia<span className="text-brand">.Broker</span></Link>
          <Link to="/listings" className="text-sm text-brand hover:underline">← All listings</Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 grid lg:grid-cols-[1fr_360px] gap-8">
        <article>
          {listing.boosted && <span className="inline-block mb-2 text-xs uppercase tracking-wider bg-brand/10 text-brand px-2 py-0.5 rounded-full">Boosted listing</span>}
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-3xl font-bold">{listing.title}</h1>
            <button onClick={toggleSave} className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm ${saved ? "border-brand bg-brand/10 text-brand" : "border-border bg-white hover:border-brand/40"}`}>
              <Heart className={`size-4 ${saved ? "fill-current" : ""}`} />
              {saved ? "Saved" : "Save"}
            </button>
          </div>
          <p className="text-muted-foreground mt-1 flex items-center gap-3 text-sm">
            <span className="flex items-center gap-1"><MapPin className="size-4" />{[listing.location_city, listing.location_state].filter(Boolean).join(", ") || "Australia"}</span>
            <span className="flex items-center gap-1"><Briefcase className="size-4" />{listing.industry}</span>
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
                        <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover hover:scale-[1.03] transition" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="mt-6 grid sm:grid-cols-3 gap-3">
            <Fact label="Asking" value={listing.price_label || (listing.price_cents ? formatAud(listing.price_cents) : "P.O.A")} />
            <Fact label="Type" value={listing.is_franchise ? "Franchise" : "Business"} />
            <Fact label="Revenue" value={listing.revenue_cents ? formatAud(listing.revenue_cents) : "—"} />
          </div>

          <h2 className="text-xl font-bold mt-8 mb-2">About the business</h2>
          <p className="whitespace-pre-wrap text-foreground/90 leading-relaxed">{listing.description || listing.summary || "No description provided."}</p>
        </article>

        <aside className="lg:sticky lg:top-6 self-start rounded-xl border border-border bg-card p-5">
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
        </aside>
      </div>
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
