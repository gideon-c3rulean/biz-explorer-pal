import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Button } from "@/components/ui/button";
import { Loader2, Upload, Users, Target, Download, Check } from "lucide-react";
import { parseBuyerSheet, rowsToBuyers, type BuyerDraft } from "@/lib/file-extract";
import { importBuyers, getBuyerBook, matchBook, type BuyerRow, type BookMatch } from "@/lib/buyer-book.functions";
import { exportXlsx, slugify } from "@/lib/deliverables";

export const Route = createFileRoute("/buyer-book")({
  head: () => ({
    meta: [
      { title: "Buyer book — upload your buyers, match them instantly | Utopia.Broker" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Import acquisition criteria and match your buyer book with business opportunities on Utopia.Broker." },
      { property: "og:title", content: "Buyer book — upload your buyers, match them instantly | Utopia.Broker" },
      { property: "og:description", content: "Import acquisition criteria and match your buyer book with business opportunities on Utopia.Broker." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: BuyerBook,
});

const money = (c: number | null) => (c ? `$${Math.round(c / 100).toLocaleString()}` : "—");

function BuyerBook() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const load = useServerFn(getBuyerBook);
  const doImport = useServerFn(importBuyers);
  const doMatch = useServerFn(matchBook);

  const [buyers, setBuyers] = useState<BuyerRow[]>([]);
  const [listingCount, setListingCount] = useState(0);
  const [matches, setMatches] = useState<BookMatch[] | null>(null);
  const [preview, setPreview] = useState<BuyerDraft[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: "/buyer-book" } });
  }, [loading, user, nav]);

  const refresh = useCallback(async () => {
    const res = await load({ data: {} } as never);
    setBuyers(res.buyers);
    setListingCount(res.listings.length);
  }, [load]);

  useEffect(() => {
    if (user) void refresh();
  }, [user, refresh]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr(null);
    setNote(null);
    setBusy("read");
    try {
      const rows = await parseBuyerSheet(file);
      const drafts = rowsToBuyers(rows);
      if (!drafts.length) {
        setErr("No buyers found. The first row should be column headings such as Name, Email, Industry, Country, Budget.");
        return;
      }
      setFileName(file.name);
      setPreview(drafts);
    } catch {
      setErr("That file could not be read. Use a CSV or Excel export of your buyer list.");
    } finally {
      setBusy(null);
    }
  }

  async function confirmImport() {
    if (!preview) return;
    setBusy("import");
    setErr(null);
    try {
      const res = await doImport({ data: { buyers: preview } });
      setPreview(null);
      setNote(`${res.imported} buyers added to your book.`);
      await refresh();
      await runMatch();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Import failed.");
    } finally {
      setBusy(null);
    }
  }

  async function runMatch() {
    setBusy("match");
    setErr(null);
    try {
      const res = await doMatch({ data: {} } as never);
      setMatches(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Matching failed.");
    } finally {
      setBusy(null);
    }
  }

  const grouped = useMemo(() => {
    const map = new Map<string, BookMatch[]>();
    for (const m of matches ?? []) {
      const list = map.get(m.listing_title) ?? [];
      list.push(m);
      map.set(m.listing_title, list);
    }
    return [...map.entries()];
  }, [matches]);

  async function exportMatches() {
    if (!matches?.length) return;
    const md = [
      "## Buyer matches",
      "",
      "| Listing | Buyer | Type | Fit |",
      "| --- | --- | --- | --- |",
      ...matches.map((m) => `| ${m.listing_title} | ${m.label} | ${m.buyer_type} | ${m.score}% |`),
    ].join("\n");
    await exportXlsx(md, { docTitle: "Buyer matches", dealName: "Buyer book", preparedBy: "Utopia.Broker", confidential: true }, `${slugify("buyer-matches")}.xlsx`);
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />
      <main className="flex-1">
        <section className="border-b border-border">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <span className="micro-label text-[color:var(--brand)]">Buyer book</span>
            <h1 className="mt-4 text-3xl md:text-4xl font-medium tracking-tight leading-[1.1]">
              Upload your buyers.
              <span className="block text-muted-foreground">Match them to your sellers instantly.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-[15px] text-muted-foreground">
              Bring the buyer list you already have — a spreadsheet, a CRM export, an old mailing list. Every buyer is
              scored against every listing you own, the moment it lands.
            </p>
            <div className="mt-8 grid grid-cols-3 gap-px bg-border border border-border max-w-lg">
              <Stat k="Buyers" v={buyers.length} />
              <Stat k="Your listings" v={listingCount} />
              <Stat k="Matches" v={matches?.length ?? 0} />
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 py-10 space-y-8">
          {err && <p className="border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{err}</p>}
          {note && (
            <p className="flex items-center gap-2 border border-border bg-secondary/40 p-3 text-sm">
              <Check className="size-4 text-[color:var(--brand)]" /> {note}
            </p>
          )}

          {/* Upload */}
          <section className="border border-border bg-card">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <p className="micro-label">Step 1</p>
                <h2 className="mt-1 text-lg font-medium tracking-tight">Import your buyer list</h2>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 bg-foreground px-5 py-2.5 text-sm font-medium text-background hover:bg-foreground/90">
                {busy === "read" ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                {busy === "read" ? "Reading…" : "Upload CSV or Excel"}
                <input type="file" accept=".csv,.xlsx,.xls" className="sr-only" onChange={onFile} disabled={!!busy} />
              </label>
            </header>
            <div className="px-5 py-4 text-sm text-muted-foreground">
              Columns we understand: <span className="text-foreground">Name, Email, Type, Industry, Country, Location, Min price, Max price, EBITDA, Notes</span>.
              Anything else is kept as notes.
            </div>

            {preview && (
              <div className="border-t border-border">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-secondary/40 px-5 py-3">
                  <p className="text-sm">
                    <span className="font-medium">{preview.length} buyers</span> read from {fileName}
                  </p>
                  <div className="flex gap-2">
                    <Button onClick={confirmImport} disabled={busy === "import"} className="h-9">
                      {busy === "import" ? <Loader2 className="size-4 animate-spin" /> : <Users className="size-4" />}
                      Add to my book
                    </Button>
                    <button onClick={() => setPreview(null)} className="text-sm text-muted-foreground hover:text-foreground">
                      Cancel
                    </button>
                  </div>
                </div>
                <div className="max-h-64 overflow-auto">
                  <Table
                    head={["Buyer", "Type", "Industries", "Countries", "Budget"]}
                    rows={preview.slice(0, 25).map((b) => [
                      b.label,
                      b.buyer_type,
                      b.industries.join(", ") || "—",
                      b.countries.join(", ") || "—",
                      `${money(b.min_price_cents)} – ${money(b.max_price_cents)}`,
                    ])}
                  />
                </div>
              </div>
            )}
          </section>

          {/* Matching */}
          <section className="border border-border bg-card">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <p className="micro-label">Step 2</p>
                <h2 className="mt-1 text-lg font-medium tracking-tight">Instant matches</h2>
              </div>
              <div className="flex gap-2">
                {!!matches?.length && (
                  <button onClick={exportMatches} className="inline-flex items-center gap-1.5 border border-border px-3 py-2 text-xs hover:border-foreground/40">
                    <Download className="size-3.5" /> Excel
                  </button>
                )}
                <Button onClick={runMatch} disabled={busy === "match" || !buyers.length} variant="outline" className="h-9">
                  {busy === "match" ? <Loader2 className="size-4 animate-spin" /> : <Target className="size-4" />}
                  Match my book
                </Button>
              </div>
            </header>

            {!buyers.length ? (
              <p className="px-5 py-10 text-center text-sm text-muted-foreground">Import a buyer list to see matches.</p>
            ) : !matches ? (
              <p className="px-5 py-10 text-center text-sm text-muted-foreground">Run the match to score every buyer against every listing you own.</p>
            ) : !matches.length ? (
              <p className="px-5 py-10 text-center text-sm text-muted-foreground">
                No matches yet. Add a listing in the{" "}
                <Link to="/deal-desk" className="underline underline-offset-4">deal desk</Link>, or widen your buyers' industries and price ranges.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {grouped.map(([title, rows]) => (
                  <div key={title} className="px-5 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-medium">{title}</h3>
                      <p className="text-xs text-muted-foreground">{rows.length} buyers</p>
                    </div>
                    <ul className="mt-3 divide-y divide-border border-t border-border">
                      {rows.slice(0, 12).map((m) => (
                        <li key={`${m.listing_id}-${m.criteria_id}`} className="flex items-center gap-4 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{m.label}</p>
                            <p className="text-xs text-muted-foreground">{m.buyer_type}</p>
                          </div>
                          <div className="w-24 shrink-0 text-right">
                            <p className="text-sm tabular-nums">{m.score}%</p>
                            <div className="mt-1 h-1 w-full bg-secondary">
                              <div className="h-full bg-[color:var(--brand)]" style={{ width: `${Math.min(100, m.score)}%` }} />
                            </div>
                          </div>
                          <Link to="/deal-desk" className="shrink-0 text-xs underline underline-offset-4">
                            Outreach
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Book */}
          {!!buyers.length && (
            <section className="border border-border bg-card">
              <header className="border-b border-border px-5 py-4">
                <p className="micro-label">Your book</p>
                <h2 className="mt-1 text-lg font-medium tracking-tight">{buyers.length} buyer mandates</h2>
              </header>
              <div className="max-h-[420px] overflow-auto">
                <Table
                  head={["Buyer", "Type", "Industries", "Countries", "Budget", "Email"]}
                  rows={buyers.map((b) => [
                    b.label,
                    b.buyer_type,
                    (b.industries ?? []).join(", ") || "—",
                    (b.countries ?? []).join(", ") || "—",
                    `${money(b.min_price_cents)} – ${money(b.max_price_cents)}`,
                    b.contact_email || "—",
                  ])}
                />
              </div>
            </section>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Stat({ k, v }: { k: string; v: number }) {
  return (
    <div className="bg-card px-4 py-3">
      <p className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground">{k}</p>
      <p className="mt-1 text-xl font-medium tabular-nums">{v}</p>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <table className="w-full text-sm">
      <thead className="sticky top-0 bg-secondary/60 text-left">
        <tr>
          {head.map((h) => (
            <th key={h} className="px-5 py-2.5 text-[10px] uppercase tracking-[0.14em] font-medium text-muted-foreground">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j} className="px-5 py-2.5 align-top">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
