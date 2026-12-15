import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Calculator, ChevronDown } from "lucide-react";
import { useMarket } from "@/components/site/MarketSwitcher";
import { ValuationOutcome } from "@/components/site/ValuationOutcome";
import { INDUSTRIES } from "@/lib/plans";
import { track } from "@/lib/funnel-events";
import { submitValuationLead } from "@/lib/valuation-lead.functions";
import {
  industryMultipleBand,
  VALUATION_CURRENCIES,
  VALUATION_MARKETS,
  valuationBusinessSchema,
  type PublicValuation,
} from "@/lib/valuation-lead";
import { INDICATIVE_VALUATION_NOTICE } from "@/lib/indicative-valuation";

type Growth = "declining" | "stable" | "growing";
type Concentration = "low" | "balanced" | "high";
type Recurring = "none" | "some" | "most";
type Basis = "ebitda" | "sde";
type Role = "broker" | "owner";

const fieldClass =
  "mt-1.5 w-full h-11 rounded-lg border border-input bg-white px-3 outline-none focus:ring-2 focus:ring-brand";

export function InstantValuation() {
  const submit = useServerFn(submitValuationLead);
  const { code, country: marketCountry } = useMarket();
  const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [country, setCountry] = useState("Australia");
  const [currencyChoice, setCurrencyChoice] = useState("AUD");
  const [customCurrency, setCustomCurrency] = useState("");
  const [revenue, setRevenue] = useState("");
  const [earnings, setEarnings] = useState("");
  const [earningsBasis, setEarningsBasis] = useState<Basis>("ebitda");
  const [years, setYears] = useState("");
  const [independence, setIndependence] = useState(30);
  const [growth, setGrowth] = useState<Growth>("stable");
  const [concentration, setConcentration] = useState<Concentration>("balanced");
  const [recurring, setRecurring] = useState<Recurring>("some");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [consent, setConsent] = useState(false);
  const [hpField, setHpField] = useState("");
  const [currencyTouched, setCurrencyTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [teaser, setTeaser] = useState<{ multipleLow: number; multipleHigh: number } | null>(null);
  const [result, setResult] = useState<PublicValuation | null>(null);
  const started = useRef(false);
  const seeded = useRef(false);

  useEffect(() => {
    if (seeded.current || code === "INTL") return;
    seeded.current = true;
    setCountry(marketCountry.name);
    if (VALUATION_CURRENCIES.includes(marketCountry.currency))
      setCurrencyChoice(marketCountry.currency);
  }, [code, marketCountry]);

  const currency = currencyChoice === "OTHER" ? customCurrency : currencyChoice;

  function onCountry(value: string) {
    seeded.current = true;
    setCountry(value);
    setResult(null);
    if (currencyTouched) return;
    const match = VALUATION_MARKETS.find(
      (market) => market.name.toLowerCase() === value.trim().toLowerCase(),
    );
    if (match) setCurrencyChoice(match.currency);
  }

  function businessInput() {
    return {
      industry,
      country,
      currency,
      revenue: parseAmount(revenue),
      earnings: parseAmount(earnings),
      earningsBasis,
      yearsTrading: years.trim() === "" ? Number.NaN : Number(years),
      independence,
      growth,
      customerConcentration: concentration,
      recurringRevenue: recurring,
    };
  }

  function preview(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setResult(null);
    const parsed = valuationBusinessSchema.safeParse(businessInput());
    if (!parsed.success) {
      setTeaser(null);
      setError(parsed.error.issues[0]?.message ?? "Check the business details and try again.");
      return;
    }
    const band = industryMultipleBand(parsed.data.industry);
    if (!band) {
      setError("Choose an industry.");
      return;
    }
    setTeaser(band);
    if (!started.current) {
      started.current = true;
      track("valuation_started", { industry: parsed.data.industry });
    }
  }

  async function capture(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!role) {
      setError("Choose whether you are a broker or an owner.");
      return;
    }
    if (!consent) {
      setError("Consent is required.");
      return;
    }
    setBusy(true);
    try {
      const response = await submit({
        data: {
          ...businessInput(),
          email,
          role,
          consent: true,
          hpField,
        },
      });
      if (!response.ok) {
        setError(response.error);
        return;
      }
      setResult(response.result);
      track("lead_captured", { role });
      track("valuation_completed", { currency: response.result.currency, role });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "This indicative range could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-7xl px-4 py-10 md:py-12">
          <span className="text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">
            Free tool
          </span>
          <h1 className="mt-2 flex items-start gap-3 text-3xl font-semibold md:text-4xl">
            <Calculator className="mt-1 size-7 shrink-0 text-brand md:size-8" />
            <span>Indicative business valuation</span>
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-6 text-white/75">
            An earnings-multiple range for a business in any country, in the currency you keep the
            accounts in. It is indicative. It is not a formal valuation, an appraisal, or financial,
            legal or accounting advice.
          </p>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-5xl flex-1 gap-8 px-4 py-8 lg:grid-cols-2 lg:py-10">
        <form
          onSubmit={preview}
          className="space-y-5 rounded-2xl border border-border bg-card p-4 sm:p-6"
        >
          <Field label="Industry" htmlFor="v-industry">
            <div className="relative">
              <select
                id="v-industry"
                value={industry}
                onChange={(event) => {
                  setIndustry(event.target.value);
                  setResult(null);
                }}
                className={`${fieldClass} appearance-none pr-9`}
              >
                {INDUSTRIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </Field>

          <Field label="Country" htmlFor="v-country">
            <input
              id="v-country"
              list="valuation-countries"
              value={country}
              onChange={(event) => onCountry(event.target.value)}
              className={fieldClass}
              placeholder="Any country"
              autoComplete="country-name"
            />
            <datalist id="valuation-countries">
              {VALUATION_MARKETS.map((market) => (
                <option key={market.name} value={market.name} />
              ))}
            </datalist>
          </Field>

          <Field label="Currency of the figures" htmlFor="v-currency">
            <div className="relative">
              <select
                id="v-currency"
                value={currencyChoice}
                onChange={(event) => {
                  setCurrencyTouched(true);
                  setCurrencyChoice(event.target.value);
                  setResult(null);
                }}
                className={`${fieldClass} appearance-none pr-9`}
              >
                {VALUATION_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
                <option value="OTHER">Other currency code</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
            {currencyChoice === "OTHER" && (
              <input
                aria-label="Currency code"
                value={customCurrency}
                onChange={(event) => {
                  setCustomCurrency(event.target.value.toUpperCase().slice(0, 3));
                  setResult(null);
                }}
                placeholder="e.g. FJD"
                className={fieldClass}
              />
            )}
          </Field>

          <Field label={`Annual revenue (${currency || "currency"})`} htmlFor="v-revenue">
            <input
              id="v-revenue"
              inputMode="decimal"
              value={revenue}
              onChange={(event) => {
                setRevenue(event.target.value);
                setResult(null);
              }}
              placeholder="e.g. 800000"
              className={fieldClass}
            />
          </Field>

          <fieldset>
            <legend className="text-sm font-semibold">Earnings measure</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Choice
                pressed={earningsBasis === "ebitda"}
                onClick={() => {
                  setEarningsBasis("ebitda");
                  setResult(null);
                }}
              >
                EBITDA
              </Choice>
              <Choice
                pressed={earningsBasis === "sde"}
                onClick={() => {
                  setEarningsBasis("sde");
                  setResult(null);
                }}
              >
                SDE
              </Choice>
            </div>
            <Field
              label={`Annual ${earningsBasis === "sde" ? "SDE" : "EBITDA"} (${currency || "currency"})`}
              htmlFor="v-earnings"
            >
              <input
                id="v-earnings"
                inputMode="decimal"
                value={earnings}
                onChange={(event) => {
                  setEarnings(event.target.value);
                  setResult(null);
                }}
                placeholder="e.g. 150000"
                className={fieldClass}
              />
            </Field>
            <p className="mt-1 text-xs text-muted-foreground">
              SDE is seller's discretionary earnings, the usual main-street profit figure. EBITDA is
              after a market wage for the owner. The multiple is applied to the figure you enter. It
              does not convert one measure into the other.
            </p>
          </fieldset>

          <Field label="Years trading" htmlFor="v-years">
            <input
              id="v-years"
              inputMode="numeric"
              value={years}
              onChange={(event) => {
                setYears(event.target.value.replace(/[^0-9]/g, "").slice(0, 3));
                setResult(null);
              }}
              placeholder="e.g. 8"
              className={fieldClass}
            />
          </Field>

          <div>
            <label className="text-sm font-semibold" htmlFor="v-indep">
              How does it run without the owner?
            </label>
            <input
              id="v-indep"
              type="range"
              min={0}
              max={100}
              step={10}
              value={independence}
              onChange={(event) => {
                setIndependence(Number(event.target.value));
                setResult(null);
              }}
              className="mt-2 w-full accent-[#1f83b8]"
            />
            <div className="mt-1 flex justify-between gap-3 text-xs text-muted-foreground">
              <span>Owner does everything</span>
              <span>Runs under management</span>
            </div>
          </div>

          <ChoiceGroup label="Revenue trend, last 2–3 years">
            <Choice
              pressed={growth === "declining"}
              onClick={() => {
                setGrowth("declining");
                setResult(null);
              }}
            >
              Declining
            </Choice>
            <Choice
              pressed={growth === "stable"}
              onClick={() => {
                setGrowth("stable");
                setResult(null);
              }}
            >
              Stable
            </Choice>
            <Choice
              pressed={growth === "growing"}
              onClick={() => {
                setGrowth("growing");
                setResult(null);
              }}
            >
              Growing
            </Choice>
          </ChoiceGroup>
          <ChoiceGroup label="Customer concentration">
            <Choice
              pressed={concentration === "low"}
              onClick={() => {
                setConcentration("low");
                setResult(null);
              }}
            >
              Spread out
            </Choice>
            <Choice
              pressed={concentration === "balanced"}
              onClick={() => {
                setConcentration("balanced");
                setResult(null);
              }}
            >
              Mixed
            </Choice>
            <Choice
              pressed={concentration === "high"}
              onClick={() => {
                setConcentration("high");
                setResult(null);
              }}
            >
              A few clients
            </Choice>
          </ChoiceGroup>
          <ChoiceGroup label="Recurring revenue">
            <Choice
              pressed={recurring === "none"}
              onClick={() => {
                setRecurring("none");
                setResult(null);
              }}
            >
              Little
            </Choice>
            <Choice
              pressed={recurring === "some"}
              onClick={() => {
                setRecurring("some");
                setResult(null);
              }}
            >
              Some
            </Choice>
            <Choice
              pressed={recurring === "most"}
              onClick={() => {
                setRecurring("most");
                setResult(null);
              }}
            >
              Most
            </Choice>
          </ChoiceGroup>

          {error && !teaser && <p className="text-sm text-destructive">{error}</p>}
          <button
            type="submit"
            className="inline-flex h-11 w-full items-center justify-center rounded-full bg-foreground px-5 text-sm font-semibold text-background sm:w-auto"
          >
            Preview the multiple band
          </button>
        </form>

        <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
          {!teaser && (
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                What you will see
              </h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                First, the published earnings-multiple band for the industry. The adjusted value
                range is shown after you leave an email and say whether you are a broker or an
                owner.
              </p>
              <p className="mt-4 text-xs leading-5 text-muted-foreground">
                {INDICATIVE_VALUATION_NOTICE}
              </p>
              <h3 className="mt-6 text-sm font-semibold">How the range is calculated</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                The same illustrative small-business multiples used by the broker valuation widget
                are applied to the earnings figure you enter, then adjusted for trading history,
                owner independence, growth, customer concentration and recurring revenue. Revenue is
                kept as context and is not itself multiplied. The method does not change by country,
                and the figures are not converted into another currency.
              </p>
            </div>
          )}

          {teaser && !result && (
            <form onSubmit={(event) => void capture(event)}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Industry multiple band
              </h2>
              <p className="mt-3 text-3xl font-semibold tracking-tight">
                {teaser.multipleLow.toFixed(1)}×–{teaser.multipleHigh.toFixed(1)}×
              </p>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                This is the unadjusted band for {industry.toLowerCase()}. The value range, in{" "}
                {currency || "your currency"}, is adjusted for the factors you entered and is shown
                after the details below.
              </p>
              <fieldset className="mt-6 space-y-3">
                <legend className="text-sm font-semibold">I am…</legend>
                <RoleOption
                  checked={role === "broker"}
                  onChange={() => setRole("broker")}
                  label="I'm a business broker"
                />
                <RoleOption
                  checked={role === "owner"}
                  onChange={() => setRole("owner")}
                  label="I'm an owner selling my business"
                />
              </fieldset>
              <label className="mt-4 block text-sm font-semibold" htmlFor="v-email">
                Email
                <input
                  id="v-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={fieldClass}
                  required
                />
              </label>
              <label className="mt-4 flex items-start gap-2 text-sm leading-5">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                  className="mt-1"
                  required
                />
                <span>
                  I agree to Utopia.Broker storing this email to send the indicative range and
                  related product messages.{" "}
                  <Link to="/privacy" className="underline">
                    Privacy policy
                  </Link>
                </span>
              </label>
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="v-hp">Leave this field empty</label>
                <input
                  id="v-hp"
                  name="hp_field"
                  tabIndex={-1}
                  autoComplete="off"
                  value={hpField}
                  onChange={(event) => setHpField(event.target.value)}
                />
              </div>
              {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
              <button
                type="submit"
                disabled={busy}
                className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-full bg-brand px-5 text-sm font-semibold text-brand-foreground disabled:opacity-60 sm:w-auto"
              >
                {busy ? "Preparing the range…" : "Show the indicative range"}
              </button>
            </form>
          )}

          {result && (
            <ValuationOutcome result={result} country={country} role={role || undefined} />
          )}
        </div>
      </section>
    </>
  );
}

function parseAmount(value: string) {
  const cleaned = value.replace(/,/g, "").trim();
  if (!cleaned) return Number.NaN;
  return Number(cleaned);
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="text-sm font-semibold" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </div>
  );
}

function ChoiceGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">{children}</div>
    </fieldset>
  );
}

function Choice({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`h-10 rounded-lg border px-1 text-xs font-medium sm:text-sm ${pressed ? "border-brand bg-brand/10 text-foreground" : "border-input bg-white text-muted-foreground"}`}
    >
      {children}
    </button>
  );
}

function RoleOption({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label
      className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm ${checked ? "border-brand bg-brand/10" : "border-input bg-white"}`}
    >
      <input type="radio" name="valuation-role" checked={checked} onChange={onChange} />
      {label}
    </label>
  );
}
