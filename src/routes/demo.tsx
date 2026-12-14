import { pageMeta } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { exampleListingsOptions } from "@/lib/public-listings-query";
import { ListingCard } from "@/components/site/ListingCard";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Loader2, Check, Play, RotateCcw, Copy, Upload, Download, FileText, FileType2, FileSpreadsheet, Mail } from "lucide-react";
import { runDemoDeal, type DemoInput, type DemoResult } from "@/lib/demo-desk.functions";
import { extractFinancialFile } from "@/lib/file-extract";
import { slugify, exportPdf, exportDocx, exportXlsx, exportEml, type DocMeta } from "@/lib/deliverables";

export const Route = createFileRoute("/demo")({
  loader: ({ context }) => context.queryClient.ensureQueryData(exampleListingsOptions()),
  head: () => pageMeta({
    title: "Business broker software demo — buyer matching & deal packs | Utopia.Broker",
    description: "Try Utopia.Broker’s business broker software: upload PDF or Excel financials, explore example buyer matches and download a teaser, information memorandum and financial workbook. No sign-up required.",
    path: "/demo",
  }),
  component: Demo,
});

const PRESETS: { label: string; value: DemoInput }[] = [
  {
    label: "Commercial cleaning · Sydney",
    value: {
      name: "Harbour City Commercial Cleaning",
      industry: "Cleaning & facility services",
      country: "Australia",
      location: "Sydney, NSW",
      askingPrice: "$1,850,000",
      revenue: "$3,400,000",
      ebitda: "$610,000",
      notes:
        "42 recurring commercial contracts, average tenure 4.2 years. Owner works 15 hrs/week on sales, salary $180k. Two family vehicles run through the business ($24k). One-off legal settlement of $38k last year. 31 staff, mostly part-time.",
    },
  },
  {
    label: "Dental practice · Auckland",
    value: {
      name: "Ponsonby Dental Group",
      industry: "Healthcare",
      country: "New Zealand",
      location: "Auckland",
      askingPrice: "NZ$2,400,000",
      revenue: "NZ$2,900,000",
      ebitda: "NZ$720,000",
      notes:
        "Three chairs, two associate dentists on contract, 4,800 active patients. Principal dentist clinical 3 days/week, salary NZ$260k. Lease has 6 years to run. Equipment refit completed 2024.",
    },
  },
  {
    label: "B2B SaaS · Austin",
    value: {
      name: "Ledgerlane Software",
      industry: "Software & technology",
      country: "United States",
      location: "Austin, TX",
      askingPrice: "$6,200,000",
      revenue: "$2,100,000 ARR",
      ebitda: "$780,000",
      notes:
        "94% gross margin, net revenue retention 112%, churn 1.1%/mo. Top customer 9% of ARR. 11 staff, fully remote. Founder salary $150k, R&D capitalised $90k.",
    },
  },
];

const STEPS = [
  "Reading the financials",
  "Normalising earnings and add-backs",
  "Setting the valuation range",
  "Writing the teaser and IM",
  "Scoring buyer mandates",
];

/* ---------------------- deliverable builders ---------------------- */

type Fmt = "pdf" | "docx" | "xlsx" | "eml";

function financialsMd(r: DemoResult) {
  const rows = [
    "| Line | Value |",
    "| --- | --- |",
    `| Normalised EBITDA | ${r.financials.normalised_ebitda} |`,
    `| Valuation low | ${r.financials.valuation_low} |`,
    `| Valuation high | ${r.financials.valuation_high} |`,
    `| Multiple | ${r.financials.multiple} |`,
    ...(r.financials.metrics ?? []).map((m) => `| ${m.label} | ${m.value} |`),
  ].join("\n");
  const addbacks = [
    "| Add-back | Amount |",
    "| --- | --- |",
    ...(r.financials.addbacks ?? []).map((a) => `| ${a.label} | ${a.amount} |`),
  ].join("\n");
  return `## Financial overview\n\n${rows}\n\n## Add-backs applied\n\n${addbacks}\n\n## Commentary\n\n${r.financials.commentary}`;
}

function imMd(r: DemoResult) {
  return [
    `## Executive summary\n\n${r.summary}`,
    ...(r.im_sections ?? []).map((s) => `## ${s.heading}\n\n${s.body}`),
    financialsMd(r),
  ].join("\n\n");
}

function buyersMd(r: DemoResult) {
  const rows = [
    "| Buyer mandate | Type | Fit | Rationale |",
    "| --- | --- | --- | --- |",
    ...r.buyers.map((b) => `| ${b.name} | ${b.type} | ${Math.round(b.score)}% | ${b.rationale} |`),
  ].join("\n");
  return `## Matched buyer mandates\n\n${rows}\n\n## Outreach email\n\n${r.outreach_email}`;
}

function demoDocs(r: DemoResult) {
  return [
    { id: "financials", title: "Buyer-ready financial model", hint: "Normalised earnings, add-backs, valuation range", md: financialsMd(r), formats: ["xlsx", "pdf", "docx"] as Fmt[] },
    { id: "teaser", title: "Anonymous teaser", hint: "Blind one-pager for pre-NDA buyers", md: `## Confidential opportunity\n\n${r.teaser}`, formats: ["pdf", "docx"] as Fmt[] },
    { id: "im", title: "Information Memorandum", hint: "Full IM with cover page and disclaimer", md: imMd(r), formats: ["pdf", "docx"] as Fmt[] },
    { id: "buyers", title: "Buyer shortlist & outreach", hint: "Scored mandates plus the ready-to-send email", md: buyersMd(r), formats: ["xlsx", "pdf", "eml"] as Fmt[] },
  ];
}

const FMT: Record<Fmt, { label: string; icon: typeof FileText }> = {
  pdf: { label: "PDF", icon: FileText },
  docx: { label: "Word", icon: FileType2 },
  xlsx: { label: "Excel", icon: FileSpreadsheet },
  eml: { label: "Email", icon: Mail },
};

function Demo() {
  const run = useServerFn(runDemoDeal);
  const [form, setForm] = useState<DemoInput>(PRESETS[0].value);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(-1);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<DemoResult | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [copied, setCopied] = useState(false);
  const outRef = useRef<HTMLDivElement>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [dl, setDl] = useState<string | null>(null);

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!picked.length) return;
    setReading(true);
    setErr(null);
    try {
      for (const f of picked.slice(0, 3)) {
        const ex = await extractFinancialFile(f);
        if (!ex.text.trim()) {
          setErr(`${f.name} has no readable text — it may be a scan. Type the key numbers instead.`);
          continue;
        }
        setFiles((p) => [...p, ex.name]);
        setForm((prev) => ({
          ...prev,
          notes: `${prev.notes ? `${prev.notes}\n\n` : ""}--- ${ex.name} ---\n${ex.text}`.slice(0, 20000),
        }));
      }
    } catch {
      setErr("That file could not be read. Try a PDF with selectable text, or an Excel/CSV export.");
    } finally {
      setReading(false);
    }
  }

  async function download(docId: string, fmt: Fmt) {
    if (!result) return;
    const doc = demoDocs(result).find((d) => d.id === docId);
    if (!doc) return;
    setDl(`${docId}-${fmt}`);
    try {
      const meta: DocMeta = {
        docTitle: doc.title,
        dealName: form.name || "Confidential business",
        dealMeta: [form.industry, form.location, form.country].filter(Boolean).join(" · "),
        preparedBy: "Utopia.Broker",
        confidential: docId !== "teaser",
      };
      const file = `${slugify(form.name || "deal")}-${doc.id}`;
      if (fmt === "pdf") await exportPdf(doc.md, meta, `${file}.pdf`);
      else if (fmt === "docx") await exportDocx(doc.md, meta, `${file}.docx`);
      else if (fmt === "xlsx") await exportXlsx(doc.md, meta, `${file}.xlsx`);
      else await exportEml(`Confidential opportunity — ${form.industry}`, result.outreach_email, `${file}.eml`);
    } finally {
      setDl(null);
    }
  }

  async function downloadPack() {
    if (!result) return;
    for (const d of demoDocs(result)) {
      // eslint-disable-next-line no-await-in-loop
      await download(d.id, d.formats[0]!);
    }
  }

  // Pipeline ticker — gives the wait a visible shape rather than one spinner.
  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 2600);
    return () => clearInterval(t);
  }, [busy]);

  // Stage the reveal so the output reads as a pipeline finishing, not a dump.
  useEffect(() => {
    if (!result) return;
    setRevealed(1);
    const t = setInterval(() => setRevealed((r) => (r >= 5 ? (clearInterval(t), r) : r + 1)), 550);
    return () => clearInterval(t);
  }, [result]);

  const set = (k: keyof DemoInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function go() {
    setErr(null);
    setResult(null);
    setRevealed(0);
    setBusy(true);
    try {
      const res = (await run({ data: form })) as DemoResult;
      setResult(res);
      setTimeout(() => outRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong — please try again.");
    } finally {
      setBusy(false);
      setStep(-1);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Masthead */}
        <section className="border-b border-border">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <span className="micro-label text-[color:var(--brand)]">Live demo</span>
            <h1 className="mt-4 max-w-3xl text-3xl md:text-5xl font-medium leading-[1.08] tracking-tight">
              Business broker software.
              <span className="block text-muted-foreground">From financials to buyer matches.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-[15px] text-muted-foreground">
              Upload PDF or Excel financials, or choose a sample business in Sydney, Auckland or Austin.
              Review an AI-generated valuation, teaser, information memorandum and scored example buyer mandates,
              then download the deal pack. No sign-up required.
            </p>
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground">Sample businesses and buyer mandates are fictional. AI-generated financials and valuations are drafts for review, not verified advice or introductions to real buyers.</p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Button asChild><Link to="/auth" search={{ mode: "signup", redirect: "/buyer-book" }}>Match your own buyer book</Link></Button>
              <Link to="/pricing" className="text-sm text-brand underline underline-offset-4">Compare plans</Link>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 py-10 grid gap-8 lg:grid-cols-[380px_1fr] items-start">
          {/* Input console */}
          <div className="lg:sticky lg:top-20 border border-border bg-card">
            <div className="border-b border-border px-5 py-4">
              <p className="micro-label">Step 1 — the deal</p>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    onClick={() => { setForm(p.value); setResult(null); setErr(null); }}
                    disabled={busy}
                    className={`border px-3 py-1.5 text-xs transition ${
                      form.name === p.value.name ? "border-foreground bg-foreground text-background" : "border-border hover:border-foreground/40"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div><Label htmlFor="d-name">Business</Label><Input id="d-name" value={form.name} onChange={set("name")} className="mt-1.5" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label htmlFor="d-ind">Industry</Label><Input id="d-ind" value={form.industry} onChange={set("industry")} className="mt-1.5" /></div>
                <div><Label htmlFor="d-loc">Location</Label><Input id="d-loc" value={form.location} onChange={set("location")} className="mt-1.5" /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><Label htmlFor="d-rev">Revenue</Label><Input id="d-rev" value={form.revenue} onChange={set("revenue")} className="mt-1.5" /></div>
                <div><Label htmlFor="d-ebitda">EBITDA</Label><Input id="d-ebitda" value={form.ebitda} onChange={set("ebitda")} className="mt-1.5" /></div>
                <div><Label htmlFor="d-ask">Asking</Label><Input id="d-ask" value={form.askingPrice} onChange={set("askingPrice")} className="mt-1.5" /></div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="d-notes">Notes, add-backs, raw P&amp;L lines</Label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 border border-border px-2.5 py-1 text-xs hover:border-foreground/40">
                    {reading ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                    {reading ? "Reading…" : "Upload P&L"}
                    <input type="file" multiple accept=".pdf,.xlsx,.xls,.csv,.txt" className="sr-only" onChange={onUpload} disabled={reading || busy} />
                  </label>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">PDF, Excel or CSV — we read the numbers straight out of the file.</p>
                {files.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {files.map((f, i) => (
                      <li key={`${f}-${i}`} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Check className="size-3.5 text-[color:var(--brand)]" /> {f}
                      </li>
                    ))}
                  </ul>
                )}
                <Textarea id="d-notes" rows={6} value={form.notes} onChange={set("notes")} className="mt-1.5" />
              </div>

              <Button onClick={go} disabled={busy} className="w-full h-11">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
                {busy ? "Running the deal desk…" : "Run the deal desk"}
              </Button>
              <p className="text-center text-xs text-muted-foreground">No sign-up required</p>
              {result && !busy && (
                <button onClick={() => { setResult(null); setErr(null); }} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <RotateCcw className="size-3.5" /> Clear output
                </button>
              )}
              {err && <p className="border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{err}</p>}
            </div>
          </div>

          {/* Output */}
          <div ref={outRef} className="min-w-0">
            {busy && (
              <div className="border border-border bg-card p-6">
                <p className="micro-label">Working</p>
                <ul className="mt-4 space-y-3">
                  {STEPS.map((s, i) => (
                    <li key={s} className="flex items-center gap-3 text-[15px]">
                      {i < step ? (
                        <Check className="size-4 text-[color:var(--brand)]" />
                      ) : i === step ? (
                        <Loader2 className="size-4 animate-spin text-[color:var(--brand)]" />
                      ) : (
                        <span className="size-4 border border-border" />
                      )}
                      <span className={i <= step ? "" : "text-muted-foreground"}>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!busy && !result && (
              <div className="border border-dashed border-border p-10 text-center">
                <p className="text-muted-foreground text-[15px]">
                  Your valuation, teaser, information memorandum and buyer shortlist will appear here.
                </p>
              </div>
            )}

            {result && (
              <div className="space-y-6">
                {/* Valuation ledger */}
                <Panel show={revealed >= 1} label="Step 2 — normalised financials" title={result.headline}>
                  <p className="px-5 pt-4 text-[15px] text-muted-foreground">{result.summary}</p>
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 border-t border-l border-border">
                    <Metric k="Normalised EBITDA" v={result.financials.normalised_ebitda} />
                    <Metric k="Multiple" v={result.financials.multiple} />
                    <Metric k="Valuation low" v={result.financials.valuation_low} />
                    <Metric k="Valuation high" v={result.financials.valuation_high} />
                  </div>
                  <div className="grid gap-6 p-5 sm:grid-cols-2">
                    <div>
                      <p className="micro-label">Add-backs applied</p>
                      <ul className="mt-3 divide-y divide-border border-t border-border">
                        {(result.financials.addbacks ?? []).map((a, i) => (
                          <li key={i} className="flex justify-between gap-4 py-2 text-sm">
                            <span className="text-muted-foreground">{a.label}</span>
                            <span className="tabular-nums">{a.amount}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="micro-label">Key metrics</p>
                      <ul className="mt-3 divide-y divide-border border-t border-border">
                        {(result.financials.metrics ?? []).map((m, i) => (
                          <li key={i} className="flex justify-between gap-4 py-2 text-sm">
                            <span className="text-muted-foreground">{m.label}</span>
                            <span className="tabular-nums">{m.value}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <p className="border-t border-border px-5 py-4 text-sm text-muted-foreground">{result.financials.commentary}</p>
                </Panel>

                {/* Teaser */}
                <Panel show={revealed >= 2} label="Step 3 — anonymous teaser" title="Buyer-facing teaser">
                  <div className="p-5">
                    <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{result.teaser}</p>
                    <button
                      onClick={() => { navigator.clipboard.writeText(result.teaser); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                      className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Copied" : "Copy teaser"}
                    </button>
                  </div>
                </Panel>

                {/* IM */}
                <Panel show={revealed >= 3} label="Step 4 — information memorandum" title="IM draft">
                  <div className="divide-y divide-border">
                    {(result.im_sections ?? []).map((s, i) => (
                      <div key={i} className="px-5 py-4">
                        <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground">{String(i + 1).padStart(2, "0")}</p>
                        <h3 className="mt-1.5 font-medium">{s.heading}</h3>
                        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
                      </div>
                    ))}
                  </div>
                </Panel>

                {/* Buyers */}
                <Panel show={revealed >= 4} label="Step 5 — qualified buyers" title={`${result.buyers.length} buyer mandates matched`}>
                  <ul className="divide-y divide-border">
                    {result.buyers.map((b, i) => (
                      <li key={i} className="flex items-start gap-4 px-5 py-4">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium">{b.name}</p>
                          <p className="text-sm text-muted-foreground">{b.type} · {b.mandate}</p>
                          <p className="mt-1 text-sm text-muted-foreground">{b.rationale}</p>
                        </div>
                        <div className="w-28 shrink-0 text-right">
                          <p className="text-lg font-medium tabular-nums">{Math.round(b.score)}%</p>
                          <div className="mt-1 h-1 w-full bg-secondary">
                            <div className="h-full bg-[color:var(--brand)] transition-all duration-1000" style={{ width: `${Math.min(100, Math.max(0, b.score))}%` }} />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="border-t border-border p-5">
                    <p className="micro-label">Outreach email drafted</p>
                    <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-muted-foreground">{result.outreach_email}</p>
                  </div>
                </Panel>

                {/* Deliverables */}
                <Panel show={revealed >= 5} label="Step 6 — deliverables" title="Download the whole deal pack">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-5 py-4">
                    <p className="text-sm text-muted-foreground">
                      Real files, branded and ready to send — no sign-up, no watermark.
                    </p>
                    <Button onClick={downloadPack} className="h-10">
                      <Download className="size-4" /> Download deal pack
                    </Button>
                  </div>
                  <ul className="divide-y divide-border">
                    {demoDocs(result).map((d, i) => (
                      <li key={d.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                        <span className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                        <div className="min-w-[180px] flex-1">
                          <p className="font-medium">{d.title}</p>
                          <p className="text-sm text-muted-foreground">{d.hint}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {d.formats.map((f) => {
                            const Icon = FMT[f].icon;
                            const key = `${d.id}-${f}`;
                            return (
                              <button
                                key={f}
                                onClick={() => download(d.id, f)}
                                disabled={dl === key}
                                className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 text-xs hover:border-foreground/40 disabled:opacity-60"
                              >
                                {dl === key ? <Loader2 className="size-3.5 animate-spin" /> : <Icon className="size-3.5" />}
                                {FMT[f].label}
                              </button>
                            );
                          })}
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-center gap-3 border-t border-border bg-secondary/40 p-5">
                    <p className="text-sm text-muted-foreground flex-1 min-w-[220px]">
                      Like what you see? Create a free broker account and run this on your own listings.
                    </p>
                    <Link to="/auth" search={{ mode: "signup", account: "broker", redirect: "/onboarding" }} className="inline-flex h-11 items-center bg-foreground px-6 text-sm font-medium text-background">
                      Create your free broker account
                    </Link>
                    <Link to="/pricing" className="text-sm underline underline-offset-4">See pricing</Link>
                  </div>
                </Panel>
              </div>
            )}
          </div>
        </div>
        <ExampleListings />
        {result && (
          <div className="sticky bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
              <p className="text-sm">Like what you see?</p>
              <Button asChild className="bg-brand text-brand-foreground hover:bg-brand/90">
                <Link to="/auth" search={{ mode: "signup", account: "broker", redirect: "/onboarding" }}>Create your free broker account</Link>
              </Button>
            </div>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

function ExampleListings() {
  const { data } = useSuspenseQuery(exampleListingsOptions());
  if (data.length === 0) return null;
  return (
    <section className="border-t border-border">
      <div className="mx-auto max-w-6xl px-4 py-14">
        <p className="text-sm text-muted-foreground">Example listings — not for sale</p>
        <h2 className="mt-2 text-2xl font-medium">See how a listing is presented.</h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">These businesses are fictional and shown so you can see the public listing. Real listings appear as brokers publish them.</p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {data.map((listing) => <ListingCard key={listing.slug ?? listing.title} listing={listing} />)}
        </div>
      </div>
    </section>
  );
}

function Panel({ show, label, title, children }: { show: boolean; label: string; title: string; children: React.ReactNode }) {
  return (
    <section
      className={`border border-border bg-card transition-all duration-700 ${show ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3 pointer-events-none h-0 overflow-hidden"}`}
      aria-hidden={!show}
    >
      <header className="border-b border-border px-5 py-4">
        <p className="micro-label text-[color:var(--brand)]">{label}</p>
        <h2 className="mt-1.5 text-lg font-medium tracking-tight">{title}</h2>
      </header>
      {children}
    </section>
  );
}

function Metric({ k, v }: { k: string; v: string }) {
  return (
    <div className="border-r border-b border-border px-4 py-4">
      <p className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground">{k}</p>
      <p className="mt-1.5 text-[15px] font-medium tabular-nums break-words">{v}</p>
    </div>
  );
}
