import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { useBrand } from "@/lib/brand";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Sparkles,
  BarChart3,
  FileText,
  FileSpreadsheet,
  FileType2,
  Mail,
  Target,
  Send,
  Copy,
  Check,
  Loader2,
  Download,
  RefreshCw,
  Lock,
} from "lucide-react";
import {
  generateDealAsset,
  findBuyers,
  launchOutreach,
  type AssetKind,
} from "@/lib/deal-desk.functions";
import { loadBrokerEntitlements } from "@/lib/broker-products.functions";
import { DealPackCreditNotice } from "@/components/site/DealPackCreditNotice";
import { track } from "@/lib/analytics";
import {
  DEAL_PACK_COPY,
  canGenerateDealPack,
  dealPackAction,
  dealPackDenialMessage,
  dealPackNotice,
  parseDealPackCredit,
  parsePlanActive,
  type FreeDealPackCredit,
} from "@/lib/deal-pack-entitlement";
import { startCatalogueCheckout } from "@/lib/explee-commerce.functions";
import { useMarket } from "@/components/site/MarketSwitcher";
import { formatListingPrice } from "@/lib/geo";
import {
  parseMarkdown,
  slugify,
  exportPdf,
  exportDocx,
  exportXlsx,
  exportText,
  exportEml,
  type DocMeta,
} from "@/lib/deliverables";

export const Route = createFileRoute("/deal-desk")({
  head: () => ({
    meta: [
      { title: "AI Deal Desk — Utopia.Broker" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "description",
        content:
          "Prepare listing copy, financials, teasers, information memoranda and buyer outreach in the Utopia.Broker Deal Desk.",
      },
      { property: "og:title", content: "AI Deal Desk — Utopia.Broker" },
      {
        property: "og:description",
        content:
          "Prepare listing copy, financials, teasers, information memoranda and buyer outreach in the Utopia.Broker Deal Desk.",
      },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: DealDesk,
});

type Listing = {
  id: string;
  title: string;
  industry: string;
  country: string;
  status: string;
  price_cents: number | null;
  price_label: string | null;
  location_city: string | null;
};

type Asset = {
  id: string;
  kind: string;
  title: string | null;
  content: string;
  created_at: string;
};

type Match = {
  criteria_id: string;
  buyer_user_id: string;
  label: string;
  buyer_type: string;
  industries: string[];
  countries: string[];
  min_price_cents: number | null;
  max_price_cents: number | null;
  notes: string | null;
  score: number;
};

type Format = "pdf" | "docx" | "xlsx" | "md" | "eml";

const STAGES: {
  kind: AssetKind;
  label: string;
  doc: string;
  icon: typeof Sparkles;
  hint: string;
  formats: Format[];
}[] = [
  {
    kind: "listing_copy",
    label: "Listing",
    doc: "Marketplace listing copy",
    icon: Sparkles,
    hint: "Headline, summary and full description",
    formats: ["pdf", "docx", "md"],
  },
  {
    kind: "financials",
    label: "Financials",
    doc: "Buyer-ready financials",
    icon: BarChart3,
    hint: "Normalised P&L, EBITDA/SDE, valuation range",
    formats: ["xlsx", "pdf", "docx"],
  },
  {
    kind: "teaser",
    label: "Teaser",
    doc: "Anonymous teaser",
    icon: Lock,
    hint: "Blind one-pager buyers can be sent pre-NDA",
    formats: ["pdf", "docx"],
  },
  {
    kind: "im",
    label: "Memorandum",
    doc: "Information Memorandum",
    icon: FileText,
    hint: "Full IM, cover page and disclaimer included",
    formats: ["pdf", "docx"],
  },
  {
    kind: "outreach",
    label: "Outreach",
    doc: "Buyer outreach campaign",
    icon: Mail,
    hint: "Cold emails, LinkedIn and social copy",
    formats: ["eml", "docx", "md"],
  },
];

const FORMAT_META: Record<Format, { label: string; icon: typeof FileText }> = {
  pdf: { label: "PDF", icon: FileText },
  docx: { label: "Word", icon: FileType2 },
  xlsx: { label: "Excel", icon: FileSpreadsheet },
  md: { label: "Markdown", icon: FileType2 },
  eml: { label: "Email draft", icon: Mail },
};

/** Render an AI markdown asset as clean, presentable document blocks. */
function DocView({ md }: { md: string }) {
  const blocks = useMemo(() => parseMarkdown(md), [md]);
  return (
    <div className="space-y-4">
      {blocks.map((b, i) => {
        if (b.type === "table")
          return (
            <div key={i} className="overflow-x-auto border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-foreground text-background">
                    {b.head.map((h, j) => (
                      <th key={j} className="px-3 py-2 text-left font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, j) => (
                    <tr key={j} className="border-t border-border odd:bg-muted/30">
                      {b.head.map((_, k) => (
                        <td key={k} className="px-3 py-2 tabular-nums">
                          {r[k] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        if (b.type === "ul")
          return (
            <ul key={i} className="space-y-1.5">
              {b.items.map((it, j) => (
                <li key={j} className="flex gap-3 text-[14.5px] leading-relaxed">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[color:var(--brand)]" />
                  <span>{it}</span>
                </li>
              ))}
            </ul>
          );
        if (b.type === "h1" || b.type === "h2")
          return (
            <h3
              key={i}
              className="pt-3 text-[17px] font-medium tracking-tight border-t border-border first:border-0 first:pt-0"
            >
              {b.text}
            </h3>
          );
        if (b.type === "h3")
          return (
            <h4 key={i} className="text-[14px] font-medium">
              {b.text}
            </h4>
          );
        return (
          <p key={i} className="text-[14.5px] leading-relaxed text-muted-foreground">
            {b.text}
          </p>
        );
      })}
    </div>
  );
}

function DealDesk() {
  const { user, profile, loading } = useAuth();
  const { brand } = useBrand();
  const nav = useNavigate();
  const generate = useServerFn(generateDealAsset);
  const entitlements = useServerFn(loadBrokerEntitlements);
  const checkout = useServerFn(startCatalogueCheckout);
  const { code } = useMarket();
  const [packIds, setPackIds] = useState<string[]>([]);
  const [credit, setCredit] = useState<FreeDealPackCredit | null>(null);
  const [planActive, setPlanActive] = useState(false);
  const [planKnown, setPlanKnown] = useState(false);
  const [gateReady, setGateReady] = useState(false);
  const match = useServerFn(findBuyers);
  const send = useServerFn(launchOutreach);

  const [listings, setListings] = useState<Listing[]>([]);
  const [listingId, setListingId] = useState<string>("");
  const [assets, setAssets] = useState<Asset[]>([]);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sentMsg, setSentMsg] = useState<string | null>(null);
  const [open, setOpen] = useState<AssetKind | null>(null);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { mode: "signin", redirect: "/deal-desk" } });
  }, [loading, user, nav]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.all([
      entitlements().then(
        (result) => ({ ok: true as const, result }),
        () => ({ ok: false as const }),
      ),
      supabase.rpc("my_deal_pack_credit"),
    ]).then(([plan, creditRes]) => {
      if (cancelled) return;
      if (plan.ok) {
        setPackIds(plan.result.dealPackListingIds ?? []);
        setPlanActive(parsePlanActive(plan.result));
        setPlanKnown(true);
      } else {
        setPlanKnown(false);
      }
      setCredit(creditRes.error ? null : parseDealPackCredit(creditRes.data));
      setGateReady(true);
    });
    supabase
      .from("listings")
      .select("id, title, industry, country, status, price_cents, price_label, location_city")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        const rows = (data ?? []) as Listing[];
        setListings(rows);
        setListingId((cur) => cur || rows[0]?.id || "");
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!listingId) return;
    setMatches(null);
    setSelected({});
    setSentMsg(null);
    setOpen(null);
    (supabase as any)
      .from("deal_assets")
      .select("id, kind, title, content, created_at")
      .eq("listing_id", listingId)
      .order("created_at", { ascending: false })
      .then(({ data }: { data: Asset[] | null }) => setAssets(data ?? []));
  }, [listingId]);

  const listing = useMemo(
    () => listings.find((l) => l.id === listingId) ?? null,
    [listings, listingId],
  );
  const packKind = (kind: AssetKind) => kind === "teaser" || kind === "im" || kind === "financials";
  const emailVerified = Boolean(user?.email_confirmed_at);
  const packDecision =
    user && listingId
      ? canGenerateDealPack(
          { id: user.id, emailVerified, planActive, freeCredit: credit },
          { id: listingId, paidDealPack: packIds.includes(listingId) },
        )
      : null;
  const packAction = packDecision ? dealPackAction(packDecision, planKnown) : "wait";
  const notice = dealPackNotice({ credit, planActive, planKnown, emailVerified });

  /** Latest asset per kind. */
  const latest = useMemo(() => {
    const map: Record<string, Asset> = {};
    for (const a of assets) if (!map[a.kind]) map[a.kind] = a;
    return map;
  }, [assets]);

  const ready = STAGES.filter((s) => latest[s.kind]).length;
  const pct = Math.round((ready / STAGES.length) * 100);

  const meta: DocMeta = {
    docTitle: "",
    dealName: listing?.title ?? "Deal",
    dealMeta: listing
      ? [listing.industry, [listing.location_city, listing.country].filter(Boolean).join(", ")]
          .filter(Boolean)
          .join(" · ")
      : "",
    preparedBy: brand?.firm_name ?? profile?.company_name ?? "",
    brand: brand
      ? {
          name: brand.firm_name,
          color: brand.primary_color,
          logo: brand.logo_url,
          website: brand.website,
          email: brand.contact_email,
          phone: brand.phone,
          disclaimer: brand.disclaimer,
        }
      : null,
  };

  async function download(kind: AssetKind, format: Format) {
    const asset = latest[kind];
    if (!asset) return;
    const stage = STAGES.find((s) => s.kind === kind)!;
    const base = `${slugify(listing?.title ?? "deal")}-${kind.replace("_", "-")}`;
    const docMeta: DocMeta = {
      ...meta,
      docTitle: stage.doc,
      confidential: kind !== "listing_copy",
    };
    setBusy(`${kind}:${format}`);
    try {
      if (format === "pdf") await exportPdf(asset.content, docMeta, `${base}.pdf`);
      else if (format === "docx") await exportDocx(asset.content, docMeta, `${base}.docx`);
      else if (format === "xlsx") await exportXlsx(asset.content, docMeta, `${base}.xlsx`);
      else if (format === "eml")
        exportEml(
          subject || `Acquisition opportunity — ${listing?.industry ?? "business"}`,
          asset.content,
          `${base}.eml`,
        );
      else exportText(asset.content, `${base}.md`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not build that file.");
    } finally {
      setBusy(null);
    }
  }

  async function downloadPack() {
    setBusy("pack");
    try {
      for (const s of STAGES) {
        const a = latest[s.kind];
        if (!a) continue;
        const fmt = s.formats[0] as Format;
        // eslint-disable-next-line no-await-in-loop
        await download(s.kind, fmt);
      }
    } finally {
      setBusy(null);
    }
  }

  async function buyPack() {
    if (!listingId) return;
    setBusy("pack-buy");
    setErr(null);
    try {
      const result = await checkout({
        data: { planCode: "deal_pack", countryCode: code, listingId },
      });
      window.location.href = result.url;
    } catch (cause) {
      setErr(
        cause instanceof Error
          ? cause.message
          : "Checkout could not start. No payment has been taken.",
      );
      setBusy(null);
    }
  }

  async function run(kind: AssetKind) {
    if (!listingId || !user) return;
    if (packKind(kind)) {
      const decision = canGenerateDealPack(
        { id: user.id, emailVerified, planActive, freeCredit: credit },
        { id: listingId, paidDealPack: packIds.includes(listingId) },
      );
      if (!decision.allowed) {
        setErr(dealPackDenialMessage(decision.reason));
        return;
      }
    }
    setErr(null);
    setBusy(kind);
    try {
      const asset = (await generate({ data: { listingId, kind, extra } })) as Asset & {
        freeCreditConsumed?: boolean;
      };
      setAssets((a) => [asset, ...a]);
      setOpen(kind);
      if (asset.freeCreditConsumed) {
        void track("free_deal_pack_used", { placement: "deal_desk" });
        setCredit({ usedAt: new Date().toISOString(), listingId });
      }
      if (kind === "outreach" && !subject) {
        setSubject(`Acquisition opportunity — ${listing?.industry ?? "business"}`);
        setBody(asset.content);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function runMatch() {
    if (!listingId) return;
    setErr(null);
    setBusy("match");
    try {
      const rows = (await match({ data: { listingId } })) as Match[];
      setMatches(rows);
      setSelected(Object.fromEntries(rows.map((r) => [r.criteria_id, true])));
      if (rows.length) {
        if (!subject.trim())
          setSubject(`Acquisition opportunity — ${listing?.industry ?? "business"}`);
        if (!body.trim()) {
          const source = latest["outreach"] ?? latest["teaser"] ?? latest["listing_copy"];
          setBody(
            source
              ? source.content
              : [
                  "Hello,",
                  "",
                  `We're advising on the sale of a ${listing?.industry ?? "business"} that matches your acquisition criteria.`,
                  "",
                  "Reply and we'll send the anonymous teaser and, on NDA, the full information memorandum.",
                ].join("\n"),
          );
        }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function runOutreach() {
    const criteriaIds = Object.entries(selected)
      .filter(([, v]) => v)
      .map(([k]) => k);
    setErr(null);
    setSentMsg(null);
    setBusy("send");
    try {
      const res = (await send({ data: { listingId, subject, body, criteriaIds } })) as {
        sent: number;
      };
      setSentMsg(`Sent to ${res.sent} matched ${res.sent === 1 ? "buyer" : "buyers"}.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  function copy(a: Asset) {
    navigator.clipboard.writeText(a.content);
    setCopied(a.id);
    setTimeout(() => setCopied(null), 1500);
  }

  const selectedCount = Object.values(selected).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-12">
        <span className="micro-label text-[color:var(--brand)]">Deal Desk</span>
        <h1 className="mt-3 text-3xl md:text-4xl font-medium tracking-tight">
          From financials to qualified buyers
        </h1>
        <p className="mt-3 max-w-2xl text-muted-foreground text-[15px]">
          One deal in. A complete, downloadable deal pack out — listing, financial model, teaser,
          memorandum and buyer campaign.
        </p>
        <DealPackCreditNotice kind={notice} placement="deal_desk" />

        {!listings.length ? (
          <div className="mt-10 border border-border bg-card p-8 text-center">
            <p className="text-muted-foreground">You have no listings yet.</p>
            <div className="mt-4 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/sell"
                className="inline-flex h-11 items-center bg-foreground px-6 text-sm font-medium text-background"
              >
                Add your first deal
              </Link>
              <Link
                to="/import-from-url"
                className="inline-flex h-11 items-center border border-border px-6 text-sm font-medium"
              >
                Paste a listing URL
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Cockpit */}
            <div className="mt-8 grid gap-px bg-border border border-border md:grid-cols-[1.6fr_1fr]">
              <div className="bg-card p-5">
                <label className="micro-label" htmlFor="deal-select">
                  Deal
                </label>
                <select
                  id="deal-select"
                  value={listingId}
                  onChange={(e) => setListingId(e.target.value)}
                  className="mt-2 w-full h-12 border border-border bg-background px-3 text-[15px] outline-none"
                >
                  {listings.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title} — {l.industry} · {l.status}
                    </option>
                  ))}
                </select>
                {listing && (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Asking{" "}
                    {listing.price_label ??
                      formatListingPrice(listing.price_cents ?? 0, listing.country)}{" "}
                    · {[listing.location_city, listing.country].filter(Boolean).join(", ")}
                  </p>
                )}
                <label className="micro-label mt-5 block" htmlFor="extra">
                  Financials / notes to feed the AI (optional)
                </label>
                <Textarea
                  id="extra"
                  value={extra}
                  onChange={(e) => setExtra(e.target.value)}
                  rows={4}
                  placeholder="Paste P&L lines, add-backs, owner salary, revenue by year, customer concentration…"
                  className="mt-2"
                />
              </div>

              <div className="bg-card p-5 flex flex-col justify-between">
                <div>
                  <p className="micro-label">Deal pack readiness</p>
                  <p className="mt-3 text-4xl font-medium tabular-nums">{pct}%</p>
                  <div className="mt-3 h-1.5 w-full bg-muted">
                    <div
                      className="h-full bg-[color:var(--brand)] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {ready} of {STAGES.length} deliverables built
                    {matches?.length ? ` · ${matches.length} buyer matches` : ""}
                  </p>
                </div>
                <Button
                  onClick={downloadPack}
                  disabled={!ready || busy !== null}
                  className="mt-5 w-full"
                >
                  {busy === "pack" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Download className="size-4" />
                  )}
                  Download deal pack
                </Button>
              </div>
            </div>

            {err && (
              <p className="mt-4 border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                {err}
              </p>
            )}

            {/* Pipeline */}
            <section className="mt-10">
              <div className="flex items-baseline justify-between">
                <h2 className="text-lg font-medium">Deliverables</h2>
                <span className="micro-label">Downloadable in their working format</span>
              </div>

              <div className="mt-4 space-y-px bg-border border border-border">
                {STAGES.map((s, i) => {
                  const asset = latest[s.kind];
                  const isOpen = open === s.kind;
                  return (
                    <div key={s.kind} className="bg-card">
                      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                        <div className="flex min-w-0 flex-1 items-center gap-4">
                          <span
                            className={`grid size-10 shrink-0 place-items-center border text-sm tabular-nums ${
                              asset
                                ? "border-[color:var(--brand)] text-[color:var(--brand)]"
                                : "border-border text-muted-foreground"
                            }`}
                          >
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 text-[15px] font-medium">
                              <s.icon className="size-4 text-[color:var(--brand)]" />
                              {s.doc}
                            </p>
                            <p className="mt-0.5 truncate text-sm text-muted-foreground">
                              {asset
                                ? `Built ${new Date(asset.created_at).toLocaleString()}`
                                : s.hint}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {asset &&
                            s.formats.map((f) => {
                              const F = FORMAT_META[f];
                              return (
                                <button
                                  key={f}
                                  onClick={() => download(s.kind, f)}
                                  disabled={busy !== null}
                                  className="inline-flex h-9 items-center gap-1.5 border border-border px-3 text-sm hover:border-foreground/40 hover:bg-muted/40 transition disabled:opacity-50"
                                >
                                  {busy === `${s.kind}:${f}` ? (
                                    <Loader2 className="size-3.5 animate-spin" />
                                  ) : (
                                    <F.icon className="size-3.5" />
                                  )}
                                  {F.label}
                                </button>
                              );
                            })}
                          {asset && (
                            <button
                              onClick={() => setOpen(isOpen ? null : s.kind)}
                              className="inline-flex h-9 items-center px-3 text-sm text-muted-foreground hover:text-foreground"
                            >
                              {isOpen ? "Hide" : "Preview"}
                            </button>
                          )}
                          {packKind(s.kind) && packAction === "buy" ? (
                            <button
                              type="button"
                              onClick={buyPack}
                              disabled={busy !== null}
                              className="inline-flex h-11 items-center bg-foreground px-4 text-sm font-medium text-background"
                            >
                              {busy === "pack-buy" ? "Starting checkout…" : "Buy Deal Pack"}
                            </button>
                          ) : packKind(s.kind) && packAction === "plans" ? (
                            <Link
                              to="/pricing"
                              hash="broker-plans"
                              className="inline-flex h-11 items-center bg-foreground px-4 text-sm font-medium text-background"
                            >
                              {DEAL_PACK_COPY.plansCta}
                            </Link>
                          ) : packKind(s.kind) && packAction === "email" ? (
                            <Link
                              to="/account"
                              className="inline-flex h-11 items-center bg-foreground px-4 text-sm font-medium text-background"
                            >
                              Confirm email
                            </Link>
                          ) : packKind(s.kind) && packAction === "wait" ? (
                            <button
                              type="button"
                              disabled
                              className="inline-flex h-11 items-center border border-border px-4 text-sm text-muted-foreground"
                            >
                              Checking Deal Pack…
                            </button>
                          ) : (
                            <button
                              onClick={() => run(s.kind)}
                              disabled={busy !== null}
                              className={`inline-flex h-11 items-center gap-1.5 px-4 text-sm font-medium transition disabled:opacity-50 ${
                                asset
                                  ? "border border-border hover:border-foreground/40"
                                  : "bg-foreground text-background hover:bg-foreground/90"
                              }`}
                            >
                              {busy === s.kind ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : asset ? (
                                <RefreshCw className="size-3.5" />
                              ) : (
                                <Sparkles className="size-3.5" />
                              )}
                              {asset ? "Rebuild" : "Generate"}
                            </button>
                          )}
                        </div>
                      </div>

                      {isOpen && asset && (
                        <div className="border-t border-border bg-muted/20 px-5 py-6">
                          <div className="mb-4 flex justify-end">
                            <button
                              onClick={() => copy(asset)}
                              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                            >
                              {copied === asset.id ? (
                                <Check className="size-4" />
                              ) : (
                                <Copy className="size-4" />
                              )}
                              {copied === asset.id ? "Copied" : "Copy text"}
                            </button>
                          </div>
                          <div className="mx-auto max-w-3xl bg-background border border-border p-6 sm:p-10 shadow-sm">
                            <p className="micro-label text-[color:var(--brand)]">{s.doc}</p>
                            <p className="mt-1 mb-6 text-sm text-muted-foreground">
                              {listing?.title}
                            </p>
                            <DocView md={asset.content} />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Buyer matching stage */}
                <div className="bg-card">
                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-4">
                      <span
                        className={`grid size-10 shrink-0 place-items-center border text-sm tabular-nums ${
                          matches?.length
                            ? "border-[color:var(--brand)] text-[color:var(--brand)]"
                            : "border-border text-muted-foreground"
                        }`}
                      >
                        06
                      </span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-[15px] font-medium">
                          <Target className="size-4 text-[color:var(--brand)]" />
                          Qualified buyer matches
                        </p>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                          Score this deal against live buyer mandates
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={runMatch}
                      disabled={busy !== null}
                      className="inline-flex h-9 items-center gap-1.5 bg-foreground px-4 text-sm font-medium text-background hover:bg-foreground/90 transition disabled:opacity-50"
                    >
                      {busy === "match" ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Target className="size-3.5" />
                      )}
                      Find buyers
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {matches && (
              <section className="mt-10 border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                  <h2 className="text-lg font-medium">
                    {matches.length} qualified buyer {matches.length === 1 ? "match" : "matches"}
                  </h2>
                  <span className="text-sm text-muted-foreground">{selectedCount} selected</span>
                </div>
                {matches.length === 0 ? (
                  <p className="px-5 py-8 text-sm text-muted-foreground">
                    No buyer criteria match this deal yet. Buyers can register what they're looking
                    for on the{" "}
                    <Link to="/buyer-profile" className="underline">
                      buyer profile
                    </Link>{" "}
                    page.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {matches.map((m) => (
                      <li key={m.criteria_id} className="flex items-start gap-4 px-5 py-4">
                        <input
                          type="checkbox"
                          className="mt-1.5"
                          checked={!!selected[m.criteria_id]}
                          onChange={(e) =>
                            setSelected((s) => ({ ...s, [m.criteria_id]: e.target.checked }))
                          }
                          aria-label={`Select ${m.label}`}
                        />
                        <div className="flex-1">
                          <p className="font-medium">{m.label}</p>
                          <p className="text-sm text-muted-foreground capitalize">
                            {m.buyer_type.replace("_", " ")}
                            {m.industries?.length ? ` · ${m.industries.join(", ")}` : ""}
                            {m.countries?.length ? ` · ${m.countries.join(", ")}` : ""}
                          </p>
                          {m.notes && (
                            <p className="mt-1 text-sm text-muted-foreground">{m.notes}</p>
                          )}
                        </div>
                        <span className="text-lg font-medium tabular-nums">
                          {Math.min(m.score, 100)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {matches.length > 0 && (
                  <div className="border-t border-border p-5 space-y-3">
                    <Input
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Subject line"
                    />
                    <Textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      rows={7}
                      placeholder="Your message to matched buyers — generate the outreach deliverable above for a drafted campaign."
                    />
                    <div className="flex items-center gap-3">
                      <Button onClick={runOutreach} disabled={busy !== null || !selectedCount}>
                        {busy === "send" ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Send className="size-4" />
                        )}
                        Send to {selectedCount} {selectedCount === 1 ? "buyer" : "buyers"}
                      </Button>
                      <button
                        onClick={() =>
                          exportEml(
                            subject,
                            body,
                            `${slugify(listing?.title ?? "deal")}-outreach.eml`,
                          )
                        }
                        disabled={!subject.trim() || !body.trim()}
                        className="inline-flex h-9 items-center gap-1.5 border border-border px-3 text-sm hover:border-foreground/40 transition disabled:opacity-50"
                      >
                        <Mail className="size-3.5" />
                        Download email draft
                      </button>
                      {sentMsg && (
                        <span className="text-sm text-[color:var(--brand)]">{sentMsg}</span>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {assets.length > STAGES.filter((s) => latest[s.kind]).length && (
              <section className="mt-10">
                <h2 className="text-lg font-medium">Version history</h2>
                <ul className="mt-3 divide-y divide-border border border-border bg-card">
                  {assets.map((a) => (
                    <li key={a.id} className="flex items-center justify-between px-5 py-3">
                      <div>
                        <p className="text-sm font-medium">{a.title ?? a.kind}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(a.created_at).toLocaleString()}
                        </p>
                      </div>
                      <button
                        onClick={() => copy(a)}
                        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                      >
                        {copied === a.id ? (
                          <Check className="size-4" />
                        ) : (
                          <Copy className="size-4" />
                        )}
                        {copied === a.id ? "Copied" : "Copy"}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
