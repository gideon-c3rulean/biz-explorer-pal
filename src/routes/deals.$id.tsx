import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Button } from "@/components/ui/button";
import { formatAud } from "@/lib/plans";
import { FileText, Download, Eye, Clock, Trash2, Briefcase, MapPin, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/deals/$id")({
  head: () => ({
    meta: [
      { title: "Deal room — Utopia.Broker" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Review your private Utopia.Broker deal conversation and documents with the other party." },
      { property: "og:title", content: "Deal room — Utopia.Broker" },
      { property: "og:description", content: "Review your private Utopia.Broker deal conversation and documents with the other party." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: DealRoom,
});

type Doc = {
  id: string;
  enquiry_id: string;
  uploader_id: string;
  path: string;
  label: string;
  viewed_at: string | null;
  created_at: string;
};

function DealRoom() {
  const { id } = Route.useParams();
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [enquiry, setEnquiry] = useState<any | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [denied, setDenied] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: `/deals/${id}` } });
  }, [loading, user, nav, id]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: e } = await supabase
        .from("enquiries")
        .select("*, listings(id, title, slug, status, owner_id, image_url, industry, location_city, location_state, price_label, price_cents)")
        .eq("id", id)
        .maybeSingle();
      if (!e || !e.listings) { setDenied(true); return; }
      setEnquiry(e);
      await loadDocs();
    })();
  }, [user?.id, id]);

  async function loadDocs() {
    const { data } = await supabase.from("deal_docs").select("*").eq("enquiry_id", id).order("created_at", { ascending: false });
    setDocs((data as Doc[]) ?? []);
  }

  const isBroker = !!user && !!enquiry && enquiry.listings.owner_id === user.id;

  async function upload(file: File | undefined) {
    if (!file || !user) return;
    if (file.size > 25 * 1024 * 1024) { setErr("Files must be under 25MB."); return; }
    setUploading(true); setErr(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "pdf";
      const path = `${id}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
      const { error: upErr } = await supabase.storage.from("deal-docs").upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) { setErr(upErr.message); return; }
      const { error: rowErr } = await supabase.from("deal_docs").insert({
        enquiry_id: id, uploader_id: user.id, path, label: file.name,
      });
      if (rowErr) { setErr(rowErr.message); return; }
      await loadDocs();
    } finally { setUploading(false); }
  }

  async function open(doc: Doc) {
    const { data, error } = await supabase.storage.from("deal-docs").createSignedUrl(doc.path, 60 * 10);
    if (error || !data?.signedUrl) { setErr("Couldn't open that document — try again shortly."); return; }
    if (user && doc.uploader_id !== user.id && !doc.viewed_at) {
      supabase.rpc("mark_deal_doc_viewed", { p_doc: doc.id }).then(() => loadDocs(), () => {});
    }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  async function remove(doc: Doc) {
    if (!confirm(`Remove "${doc.label}" from the deal room?`)) return;
    await supabase.from("deal_docs").delete().eq("id", doc.id);
    await supabase.storage.from("deal-docs").remove([doc.path]);
    loadDocs();
  }

  if (loading || !user) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;
  if (denied) return (
    <div className="min-h-screen bg-muted/30">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-muted-foreground">
        This deal room doesn't exist or you're not a party to it.{" "}
        <Link to="/dashboard" className="text-brand hover:underline">Back to dashboard</Link>
      </div>
    </div>
  );
  if (!enquiry) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;

  const l = enquiry.listings;

  return (
    <div className="min-h-screen bg-muted/30 flex flex-col">
      <SiteHeader />

      <div className="mx-auto max-w-3xl px-4 py-8 w-full flex-1">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><ShieldCheck className="size-6 text-brand" /> Deal room</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Private to {isBroker ? <>you and <b>{enquiry.name}</b></> : <>you and the seller's agent</>}. Documents are stored privately and shared only here.
            </p>
          </div>
          <Button asChild variant="outline"><Link to="/dashboard">Back to dashboard</Link></Button>
        </div>

        {/* Listing context */}
        <div className="mt-5 rounded-2xl border border-border bg-card p-4 flex gap-4 items-center">
          {l.image_url && <img src={l.image_url} alt="" className="hidden sm:block w-24 aspect-[16/10] rounded-lg object-cover border border-border shrink-0" />}
          <div className="min-w-0">
            {l.status === "active" ? (
              <Link to="/listings/$slug" params={{ slug: l.slug }} className="font-semibold hover:text-brand">{l.title}</Link>
            ) : (
              <span className="font-semibold">{l.title}</span>
            )}
            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-3 flex-wrap">
              <span className="flex items-center gap-1"><MapPin className="size-3" />{[l.location_city, l.location_state].filter(Boolean).join(", ") || "Australia"}</span>
              <span className="flex items-center gap-1"><Briefcase className="size-3" />{l.industry}</span>
              <span className="font-semibold text-foreground">{l.price_label || (l.price_cents ? formatAud(l.price_cents) : "P.O.A")}</span>
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Enquiry from {enquiry.name} · {new Date(enquiry.created_at).toLocaleDateString()}
            </p>
          </div>
        </div>

        {/* Upload */}
        <label className="mt-5 flex flex-col items-center justify-center gap-1 border-2 border-dashed border-border rounded-xl px-4 py-6 text-sm text-muted-foreground hover:border-brand hover:text-brand cursor-pointer transition bg-card">
          <span className="font-semibold">{uploading ? "Uploading…" : `Share a document with ${isBroker ? enquiry.name.split(" ")[0] : "the agent"}`}</span>
          <span className="text-xs">{isBroker ? "IM, financials, lease…" : "Proof of funds, offer letter…"} · PDF / images / docs · up to 25MB</span>
          <input type="file" className="hidden" disabled={uploading}
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {err && <p className="mt-2 text-sm text-destructive">{err}</p>}

        {/* Documents */}
        <div className="mt-5">
          <h2 className="font-bold text-sm uppercase tracking-wider text-muted-foreground mb-2">Documents ({docs.length})</h2>
          {docs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
              Nothing shared yet. Documents you add appear here for both parties, with viewed receipts.
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card divide-y">
              {docs.map((d) => {
                const mine = d.uploader_id === user.id;
                return (
                  <div key={d.id} className="p-4 flex items-center gap-3">
                    <div className="size-9 rounded-lg bg-brand/10 text-brand grid place-items-center shrink-0"><FileText className="size-4" /></div>
                    <div className="min-w-0 flex-1">
                      <button onClick={() => open(d)} className="font-semibold text-sm hover:text-brand truncate block text-left">{d.label}</button>
                      <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-3 flex-wrap">
                        <span>{mine ? "Shared by you" : isBroker ? `From ${enquiry.name}` : "From the agent"} · {new Date(d.created_at).toLocaleString()}</span>
                        {mine && (
                          d.viewed_at ? (
                            <span className="inline-flex items-center gap-1 text-green-700"><Eye className="size-3" /> Viewed {new Date(d.viewed_at).toLocaleString()}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1"><Clock className="size-3" /> Not viewed yet</span>
                          )
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => open(d)} className="inline-flex items-center gap-1 text-xs text-brand hover:underline"><Download className="size-3.5" /> Open</button>
                      {mine && (
                        <button onClick={() => remove(d)} className="inline-flex items-center gap-1 text-xs text-destructive hover:underline"><Trash2 className="size-3.5" /> Remove</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <p className="mt-6 text-xs text-muted-foreground text-center">
          Both parties can share and remove their own documents. Downloads use short-lived signed links.
        </p>
      </div>
    </div>
  );
}
