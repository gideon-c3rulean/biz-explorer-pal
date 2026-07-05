import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { fetchListingMeta } from "@/lib/listing-import";
import { Button } from "@/components/ui/button";
import { DownloadCloud, Check, X, LoaderCircle } from "lucide-react";

type RowState =
  | { url: string; state: "pending" }
  | { url: string; state: "ok"; id: string; title: string }
  | { url: string; state: "error"; message: string };

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80) + "-" + Math.random().toString(36).slice(2, 6);
}

/**
 * Paste listing URLs from other platforms (SeekBusiness, BizBuySell, a broker's
 * own site…) — we fetch each page server-side, lift its metadata and create a
 * pre-filled draft the broker can polish in the editor and activate.
 */
export function ImportListings({ userId, onImported }: { userId: string; onImported: () => void }) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<RowState[]>([]);

  async function run() {
    const urls = Array.from(new Set(
      raw.split(/\s+/).map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s)),
    )).slice(0, 10);
    if (urls.length === 0) return;
    setBusy(true);
    setRows(urls.map((url) => ({ url, state: "pending" as const })));

    for (const url of urls) {
      try {
        const meta = await fetchListingMeta({ data: { url } });
        const row = {
          owner_id: userId,
          title: meta.title ?? "Imported listing",
          slug: slugify(meta.title ?? "imported-listing"),
          summary: meta.summary,
          description: meta.description,
          industry: "Miscellaneous",
          price_cents: meta.priceCents,
          location_state: meta.state,
          image_url: meta.image,
          images: meta.image ? [meta.image] : [],
          status: "draft" as const,
        };
        let { data: inserted, error } = await supabase.from("listings")
          .insert({ ...row, source_url: meta.sourceUrl }).select("id, title").single();
        if (error && (error.code === "PGRST204" || /schema cache/i.test(error.message))) {
          // source_url migration not applied yet — import without provenance.
          ({ data: inserted, error } = await supabase.from("listings").insert(row).select("id, title").single());
        }
        if (error || !inserted) throw new Error(error?.message ?? "Insert failed");
        setRows((prev) => prev.map((r) => r.url === url ? { url, state: "ok", id: inserted.id, title: inserted.title } : r));
      } catch (e) {
        setRows((prev) => prev.map((r) => r.url === url ? { url, state: "error", message: (e as Error).message } : r));
      }
    }
    setBusy(false);
    onImported();
  }

  return (
    <div className="rounded-xl border border-border bg-card mb-5">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center gap-3 p-4 text-left">
        <div className="size-9 rounded-full bg-brand/10 text-brand grid place-items-center shrink-0"><DownloadCloud className="size-4" /></div>
        <div className="flex-1 min-w-0">
          <h2 className="font-bold text-sm">Import listings from other platforms</h2>
          <p className="text-xs text-muted-foreground">Paste links from SeekBusiness, BizBuySell or your own website — we'll pull the details in as drafts.</p>
        </div>
        <span className="text-xs text-brand font-semibold shrink-0">{open ? "Close" : "Import"}</span>
      </button>

      {open && (
        <div className="border-t border-border p-4 space-y-3">
          <textarea
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            rows={3}
            placeholder={"One URL per line, up to 10 at a time:\nhttps://www.seekbusiness.com.au/listing/…\nhttps://www.bizbuysell.com/Business-Opportunity/…"}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand font-mono"
          />
          <div className="flex items-center gap-3">
            <Button type="button" onClick={run} disabled={busy || !raw.trim()} className="bg-brand hover:bg-brand/90 text-brand-foreground">
              {busy ? "Importing…" : "Import as drafts"}
            </Button>
            <span className="text-xs text-muted-foreground">Imports never publish automatically — you review each draft first.</span>
          </div>

          {rows.length > 0 && (
            <ul className="space-y-1.5 text-sm">
              {rows.map((r) => (
                <li key={r.url} className="flex items-center gap-2">
                  {r.state === "pending" && <LoaderCircle className="size-4 animate-spin text-muted-foreground shrink-0" />}
                  {r.state === "ok" && <Check className="size-4 text-green-600 shrink-0" />}
                  {r.state === "error" && <X className="size-4 text-destructive shrink-0" />}
                  <span className="truncate text-muted-foreground max-w-[45%]">{r.url}</span>
                  {r.state === "ok" && (
                    <>
                      <span className="truncate font-medium">→ {r.title}</span>
                      <Link to="/edit/$id" params={{ id: r.id }} className="text-brand hover:underline shrink-0">Review & publish ›</Link>
                    </>
                  )}
                  {r.state === "error" && <span className="text-destructive truncate">{r.message}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
