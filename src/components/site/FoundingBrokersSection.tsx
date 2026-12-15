import { Link } from "@tanstack/react-router";
import { dealPackCountCopy, FOUNDING_PROOF_COPY } from "@/lib/founding-proof";

export function FoundingBrokersSection({ dealPackCount }: { dealPackCount: number | null }) {
  const packCount = dealPackCountCopy(dealPackCount);

  return (
    <section aria-labelledby="founding-brokers-heading" className="mt-8 border border-border bg-card p-5 sm:p-8">
      <p className="text-sm text-muted-foreground">Utopia.Broker</p>
      <h2 id="founding-brokers-heading" className="mt-2 text-2xl font-medium tracking-tight">
        {FOUNDING_PROOF_COPY.heading}
      </h2>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">{FOUNDING_PROOF_COPY.intro}</p>
      {packCount && <p className="mt-3 text-sm font-medium">{packCount}</p>}
      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        <li className="border border-border p-4">
          <h3 className="text-sm font-medium">{FOUNDING_PROOF_COPY.importTitle}</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{FOUNDING_PROOF_COPY.importDetail}</p>
          <Link to="/import-from-url" className="mt-3 inline-flex text-sm text-brand underline underline-offset-4">
            {FOUNDING_PROOF_COPY.importAction}
          </Link>
        </li>
        <li className="border border-border p-4">
          <h3 className="text-sm font-medium">{FOUNDING_PROOF_COPY.dealPackTitle}</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{FOUNDING_PROOF_COPY.dealPackDetail}</p>
          <Link to="/deal-desk" className="mt-3 inline-flex text-sm text-brand underline underline-offset-4">
            {FOUNDING_PROOF_COPY.dealPackAction}
          </Link>
        </li>
        <li className="border border-border p-4">
          <h3 className="text-sm font-medium">{FOUNDING_PROOF_COPY.valuationTitle}</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{FOUNDING_PROOF_COPY.valuationDetail}</p>
          <Link to="/valuation" className="mt-3 inline-flex text-sm text-brand underline underline-offset-4">
            {FOUNDING_PROOF_COPY.valuationAction}
          </Link>
        </li>
      </ul>
      <Link
        to="/auth"
        search={{ mode: "signup", account: "broker", redirect: "/onboarding" }}
        className="mt-5 inline-flex h-11 items-center bg-foreground px-5 text-sm font-medium text-background"
      >
        {FOUNDING_PROOF_COPY.join}
      </Link>
    </section>
  );
}
