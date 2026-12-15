import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Check, FileText, Loader2, Lock } from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { useBrand } from "@/lib/brand";
import { useMarket } from "@/components/site/MarketSwitcher";
import { track } from "@/lib/analytics";
import { dealPackDenialMessage, type DealPackReason } from "@/lib/deal-pack-entitlement";
import { generateDealAsset } from "@/lib/deal-desk.functions";
import { exportPdf, slugify, type DocMeta } from "@/lib/deliverables";
import { ENABLED_COUNTRIES, getCountry } from "@/lib/geo";
import { readListingUrl, saveImportedListing } from "@/lib/listing-url.functions";
import type { ExtractedListing } from "@/lib/listing-url-extract";
import { INDUSTRIES } from "@/lib/plans";
import { startCatalogueCheckout } from "@/lib/explee-commerce.functions";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/import-from-url")({
  head: () => {
    const head = pageMeta({
      title: "Paste a listing URL — Utopia.Broker",
      description:
        "Read a public business listing, save a private draft, and prepare a teaser and information memorandum.",
      path: "/import-from-url",
    });
    return { ...head, meta: [...head.meta, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: ImportFromUrlPage,
});

type StepId = "fetch" | "review" | "draft" | "teaser" | "im";
type StepState = "pending" | "active" | "done" | "skipped";
type Asset = {
  id: string;
  kind: string;
  title: string | null;
  content: string;
  created_at: string;
};

const STEPS: { id: StepId; label: string }[] = [
  { id: "fetch", label: "Fetching the listing" },
  { id: "review", label: "Review the fields" },
  { id: "draft", label: "Saving a private draft" },
  { id: "teaser", label: "Writing the teaser" },
  { id: "im", label: "Writing the information memorandum" },
];

function majorInput(value: string): number | null {
  const trimmed = value.trim().replace(/,/g, "");
  if (!trimmed) return null;
  if (!/^\d+(\.\d+)?$/.test(trimmed))
    throw new Error("Enter amounts as numbers, without currency symbols.");
  const amount = Number(trimmed);
  if (amount > 1_000_000_000_000) throw new Error("That amount is too large.");
  return amount;
}

function optionalInt(value: string, label: string, min: number, max: number): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) throw new Error(`${label} must be a whole number.`);
  const amount = Number(trimmed);
  if (amount < min || amount > max) throw new Error(`${label} is out of range.`);
  return amount;
}

function ImportFromUrlPage() {
  const read = useServerFn(readListingUrl);
  const save = useServerFn(saveImportedListing);
  const generate = useServerFn(generateDealAsset);
  const checkout = useServerFn(startCatalogueCheckout);
  const { profile } = useAuth();
  const { brand } = useBrand();
  const { billingCountry } = useMarket();

  const [url, setUrl] = useState("");
  const [draft, setDraft] = useState<ExtractedListing | null>(null);
  const [price, setPrice] = useState("");
  const [revenue, setRevenue] = useState("");
  const [ebitda, setEbitda] = useState("");
  const [employees, setEmployees] = useState("");
  const [year, setYear] = useState("");
  const [steps, setSteps] = useState<Record<StepId, StepState>>({
    fetch: "pending",
    review: "pending",
    draft: "pending",
    teaser: "pending",
    im: "pending",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listingId, setListingId] = useState<string | null>(null);
  const [access, setAccess] = useState<{ canGenerate: boolean; reason: DealPackReason } | null>(
    null,
  );
  const [teaser, setTeaser] = useState<Asset | null>(null);
  const [memorandum, setMemorandum] = useState<Asset | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!busy || startedAt == null) return;
    const timer = window.setInterval(
      () => setElapsed(Math.round((Date.now() - startedAt) / 1000)),
      500,
    );
    return () => window.clearInterval(timer);
  }, [busy, startedAt]);

  function mark(id: StepId, state: StepState) {
    setSteps((current) => ({ ...current, [id]: state }));
  }

  async function readUrl(event: FormEvent) {
    event.preventDefault();
    setError("");
    setListingId(null);
    setAccess(null);
    setTeaser(null);
    setMemorandum(null);
    setDraft(null);
    setBusy(true);
    setStartedAt(Date.now());
    setElapsed(0);
    setSteps({
      fetch: "active",
      review: "pending",
      draft: "pending",
      teaser: "pending",
      im: "pending",
    });
    try {
      const result = await read({ data: { url: url.trim() } });
      setDraft(result);
      setPrice(result.price_major == null ? "" : String(result.price_major));
      setRevenue(result.revenue_major == null ? "" : String(result.revenue_major));
      setEbitda(result.ebitda_major == null ? "" : String(result.ebitda_major));
      setEmployees(result.employees == null ? "" : String(result.employees));
      setYear(result.established_year == null ? "" : String(result.established_year));
      mark("fetch", "done");
      mark("review", "active");
    } catch (cause) {
      mark("fetch", "pending");
      setError(cause instanceof Error ? cause.message : "The listing could not be read.");
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError("");
    setBusy(true);
    if (startedAt == null) setStartedAt(Date.now());
    mark("review", "done");
    mark("draft", "active");
    try {
      const payload = {
        source_url: draft.source_url,
        title: draft.title,
        summary: draft.summary,
        description: draft.description,
        industry: draft.industry,
        country: draft.country,
        location_city: draft.location_city,
        location_state: draft.location_state,
        price_label: draft.price_label,
        image_url: draft.image_url,
        price_major: majorInput(price),
        revenue_major: majorInput(revenue),
        ebitda_major: majorInput(ebitda),
        employees: optionalInt(employees, "Employees", 0, 100_000),
        established_year: optionalInt(year, "Year established", 1800, 2100),
      };
      const saved = await save({ data: payload });
      setListingId(saved.id);
      setAccess({ canGenerate: saved.can_generate, reason: saved.deal_pack_reason });
      mark("draft", "done");
      void track("first_listing_created", { channel: "import" });
      if (
        !saved.can_generate ||
        (saved.deal_pack_reason !== "free_credit" && saved.deal_pack_reason !== "paid_deal_pack")
      ) {
        mark("teaser", "skipped");
        mark("im", "skipped");
        return;
      }
      mark("teaser", "active");
      mark("im", "active");
      const [teaserResult, imResult] = await Promise.allSettled([
        generate({ data: { listingId: saved.id, kind: "teaser" } }),
        generate({ data: { listingId: saved.id, kind: "im" } }),
      ]);
      const teaserAsset =
        teaserResult.status === "fulfilled"
          ? (teaserResult.value as Asset & { freeCreditConsumed?: boolean })
          : null;
      const imAsset =
        imResult.status === "fulfilled"
          ? (imResult.value as Asset & { freeCreditConsumed?: boolean })
          : null;
      if (teaserAsset) {
        setTeaser(teaserAsset);
        mark("teaser", "done");
      } else {
        mark("teaser", "pending");
      }
      if (imAsset) {
        setMemorandum(imAsset);
        mark("im", "done");
      } else {
        mark("im", "pending");
      }
      if (teaserAsset?.freeCreditConsumed || imAsset?.freeCreditConsumed) {
        void track("free_deal_pack_used", { placement: "deal_desk" });
      }
      const problems = [teaserResult, imResult].filter((result) => result.status === "rejected");
      if (problems.length) {
        const reason = problems[0]?.status === "rejected" ? problems[0].reason : null;
        setError(
          reason instanceof Error
            ? reason.message
            : "One of the documents could not be written. The draft is saved.",
        );
      }
    } catch (cause) {
      mark("draft", "pending");
      mark("review", "active");
      setError(cause instanceof Error ? cause.message : "The draft could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function buyPack() {
    if (!listingId) return;
    setBusy(true);
    setError("");
    try {
      const result = await checkout({
        data: { planCode: "deal_pack", countryCode: billingCountry, listingId },
      });
      window.location.href = result.url;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Checkout could not start. No payment has been taken.",
      );
      setBusy(false);
    }
  }

  async function download(kind: "teaser" | "im", asset: Asset) {
    if (!draft) return;
    const docMeta: DocMeta = {
      docTitle: kind === "teaser" ? "Anonymous teaser" : "Information Memorandum",
      dealName: draft.title,
      dealMeta: [draft.industry, [draft.location_city, draft.country].filter(Boolean).join(", ")]
        .filter(Boolean)
        .join(" · "),
      preparedBy: brand?.firm_name ?? profile?.company_name ?? "",
      confidential: true,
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
    await exportPdf(
      asset.content,
      docMeta,
      `${slugify(draft.title)}-${kind === "teaser" ? "teaser" : "im"}.pdf`,
    );
  }

  const showProgress = steps.fetch !== "pending" || busy;
  const regions = draft ? getCountry(draft.country).regions : [];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <p className="text-sm text-muted-foreground">Broker workspace</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Paste a listing URL</h1>
        <p className="mt-3 text-base leading-7 text-muted-foreground">
          Read a public listing, check the fields, and save a private draft. When this listing has a
          Deal Pack on an active broker plan, the teaser and information memorandum are written with
          the same Deal Desk documents. That writing step usually finishes within a minute.
        </p>

        <form onSubmit={(event) => void readUrl(event)} className="mt-8 grid gap-3">
          <Label htmlFor="listing-url">Listing URL</Label>
          <Input
            id="listing-url"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            placeholder="https://"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            className="h-12 text-base"
          />
          <Button type="submit" disabled={busy} className="h-12 w-full sm:w-auto">
            {busy && steps.fetch === "active" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FileText className="size-4" />
            )}
            Read listing
          </Button>
          <p className="text-sm text-muted-foreground">
            Public http(s) pages only. Up to 20 URLs an hour. Drafts stay private and use no listing
            credits.
          </p>
        </form>

        {showProgress && (
          <ol aria-live="polite" className="mt-8 space-y-2">
            {STEPS.map((step) => {
              const state = steps[step.id];
              return (
                <li key={step.id} className="flex items-center gap-3 text-sm">
                  <span
                    className={`grid size-6 shrink-0 place-items-center rounded-full border ${
                      state === "done"
                        ? "border-foreground bg-foreground text-background"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    {state === "active" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : state === "done" ? (
                      <Check className="size-3.5" />
                    ) : state === "skipped" ? (
                      "–"
                    ) : (
                      ""
                    )}
                  </span>
                  <span
                    className={
                      state === "pending" || state === "skipped" ? "text-muted-foreground" : ""
                    }
                  >
                    {step.label}
                    {state === "skipped" ? " (waiting on a Deal Pack)" : ""}
                  </span>
                </li>
              );
            })}
            {startedAt != null && (
              <li className="pl-9 text-sm tabular-nums text-muted-foreground">{elapsed}s</li>
            )}
          </ol>
        )}

        {error && (
          <p
            role="alert"
            className="mt-6 border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {draft && (
          <form
            onSubmit={(event) => void saveDraft(event)}
            className="mt-8 grid gap-4 border border-border bg-card p-4 sm:p-6"
          >
            <div>
              <h2 className="text-xl font-semibold">Review the draft</h2>
              <p className="mt-1 break-all text-sm text-muted-foreground">{draft.host}</p>
            </div>
            {draft.warnings.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {draft.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            )}
            <Field label="Title" id="title">
              <Input
                id="title"
                required
                minLength={2}
                maxLength={180}
                value={draft.title}
                onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                className="h-12 text-base"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Industry" id="industry">
                <select
                  id="industry"
                  className="h-12 w-full rounded-lg border border-input bg-background px-3 text-base"
                  value={draft.industry}
                  onChange={(event) => setDraft({ ...draft, industry: event.target.value })}
                >
                  {INDUSTRIES.map((industry) => (
                    <option key={industry}>{industry}</option>
                  ))}
                </select>
              </Field>
              <Field label="Country" id="country">
                <select
                  id="country"
                  className="h-12 w-full rounded-lg border border-input bg-background px-3 text-base"
                  value={draft.country}
                  onChange={(event) => setDraft({ ...draft, country: event.target.value })}
                >
                  {ENABLED_COUNTRIES.map((country) => (
                    <option key={country.code} value={country.code}>
                      {country.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="City" id="city">
                <Input
                  id="city"
                  maxLength={80}
                  value={draft.location_city}
                  onChange={(event) => setDraft({ ...draft, location_city: event.target.value })}
                  className="h-12 text-base"
                />
              </Field>
              <Field label="State / region" id="region">
                <Input
                  id="region"
                  list="listing-regions"
                  maxLength={80}
                  value={draft.location_state}
                  onChange={(event) => setDraft({ ...draft, location_state: event.target.value })}
                  className="h-12 text-base"
                />
                <datalist id="listing-regions">
                  {regions.map((region) => (
                    <option key={region} value={region} />
                  ))}
                </datalist>
              </Field>
              <Field label="Asking price" id="price">
                <Input
                  id="price"
                  inputMode="decimal"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  className="h-12 text-base"
                />
              </Field>
              <Field label="Price label" id="price-label">
                <Input
                  id="price-label"
                  maxLength={80}
                  value={draft.price_label}
                  onChange={(event) => setDraft({ ...draft, price_label: event.target.value })}
                  className="h-12 text-base"
                />
              </Field>
              <Field label="Annual revenue" id="revenue">
                <Input
                  id="revenue"
                  inputMode="decimal"
                  value={revenue}
                  onChange={(event) => setRevenue(event.target.value)}
                  className="h-12 text-base"
                />
              </Field>
              <Field label="EBITDA" id="ebitda">
                <Input
                  id="ebitda"
                  inputMode="decimal"
                  value={ebitda}
                  onChange={(event) => setEbitda(event.target.value)}
                  className="h-12 text-base"
                />
              </Field>
              <Field label="Employees" id="employees">
                <Input
                  id="employees"
                  inputMode="numeric"
                  value={employees}
                  onChange={(event) => setEmployees(event.target.value)}
                  className="h-12 text-base"
                />
              </Field>
              <Field label="Year established" id="year">
                <Input
                  id="year"
                  inputMode="numeric"
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                  className="h-12 text-base"
                />
              </Field>
            </div>
            <Field label="Summary" id="summary">
              <Textarea
                id="summary"
                maxLength={200}
                rows={3}
                value={draft.summary}
                onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
                className="text-base"
              />
            </Field>
            <Field label="Description" id="description">
              <Textarea
                id="description"
                maxLength={8000}
                rows={8}
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                className="text-base"
              />
            </Field>
            <p className="text-sm text-muted-foreground">
              Saving does not publish the listing or use a listing credit. A free account&apos;s
              first Deal Pack, or a Deal Pack already purchased for this listing, writes the teaser
              and information memorandum next.
            </p>
            <Button
              type="submit"
              disabled={busy || Boolean(listingId)}
              className="h-12 w-full sm:w-auto"
            >
              {busy && steps.draft === "active" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Lock className="size-4" />
              )}
              Save private draft
            </Button>
          </form>
        )}

        {listingId && access && !access.canGenerate && (
          <section className="mt-8 border border-border bg-card p-4 sm:p-6">
            <h2 className="text-xl font-semibold">Draft saved</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              The listing is a private draft and did not use a listing credit.{" "}
              {dealPackDenialMessage(access.reason)}
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {access.reason === "needs_purchase" ? (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void buyPack()}
                  className="h-12"
                >
                  Buy Deal Pack
                </Button>
              ) : null}
              {access.reason === "needs_plan" ? (
                <Button asChild className="h-12">
                  <Link to="/pricing">View broker plans</Link>
                </Button>
              ) : null}
              <Button asChild variant="outline" className="h-12">
                <Link to="/edit/$id" params={{ id: listingId }}>
                  Edit draft
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-12">
                <Link to="/deal-desk" search={{ listing: listingId }}>
                  Open in Deal Desk
                </Link>
              </Button>
            </div>
          </section>
        )}

        {(teaser || memorandum) && draft && (
          <section className="mt-8 space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button asChild variant="outline" className="h-12">
                <Link to="/edit/$id" params={{ id: listingId ?? "" }}>
                  Edit draft
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-12">
                <Link to="/deal-desk" search={{ listing: listingId ?? "" }}>
                  Open in Deal Desk
                </Link>
              </Button>
            </div>
            {teaser && (
              <DocumentCard
                title="Anonymous teaser"
                content={teaser.content}
                onPdf={() => void download("teaser", teaser)}
              />
            )}
            {memorandum && (
              <DocumentCard
                title="Information memorandum"
                content={memorandum.content}
                onPdf={() => void download("im", memorandum)}
              />
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function DocumentCard({
  title,
  content,
  onPdf,
}: {
  title: string;
  content: string;
  onPdf: () => void;
}) {
  return (
    <article className="border border-border bg-card p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Button type="button" variant="outline" className="h-11" onClick={onPdf}>
          <FileText className="size-4" />
          PDF
        </Button>
      </div>
      <pre className="mt-4 max-h-[32rem] overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-6">
        {content}
      </pre>
    </article>
  );
}
