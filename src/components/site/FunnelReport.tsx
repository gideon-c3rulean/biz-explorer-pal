const STEP_LABELS: Record<string, string> = {
  visit: "Visit",
  valuation: "Valuation started",
  lead: "Lead captured",
  signup: "Signup",
  first_listing: "First listing",
  checkout: "Checkout started",
  paid: "Paid",
};

const EVENT_LABELS: Record<string, string> = {
  visit: "Visit",
  valuation_started: "Valuation started",
  valuation_completed: "Valuation completed",
  lead_captured: "Lead captured",
  signup_completed: "Signup",
  first_listing_created: "First listing",
  checkout_started: "Checkout started",
  paid: "Paid",
};

export type FunnelStepRow = {
  step: string;
  step_order: number;
  people: number | string;
  from_previous: number | string | null;
  from_visit: number | string | null;
};

export type FunnelDayRow = {
  day: string;
  event_name: string;
  events: number | string;
  people: number | string;
};

export type AcquisitionFunnel = {
  available: boolean;
  steps: FunnelStepRow[];
  days: FunnelDayRow[];
};

function percent(value: number | string | null): string {
  if (value == null || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return `${(number * 100).toFixed(1)}%`;
}

export function FunnelReport({ report }: { report: AcquisitionFunnel }) {
  return (
    <section className="border-b border-border py-8">
      <h2 className="text-xl font-semibold">First-party funnel</h2>
      <p className="mt-2 max-w-3xl text-xs text-muted-foreground">
        Distinct people, not raw hits. From previous counts people who also did the step before.
        From visit counts people who also have a visit. Paid is one person even when checkout and
        the invoice are separate Stripe events. Days are UTC. Valuation and lead rows fill in when
        the valuation page records them.
      </p>
      {!report.available ? (
        <p className="mt-5 text-muted-foreground">
          Funnel reporting is unavailable until the funnel_events migration is applied.
        </p>
      ) : (
        <>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  {["Step", "People", "From previous", "From visit"].map((label) => (
                    <th key={label} className="border-b border-border p-3 text-left">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.steps.map((step) => (
                  <tr key={step.step}>
                    <td className="p-3">{STEP_LABELS[step.step] ?? step.step}</td>
                    <td className="p-3">{step.people}</td>
                    <td className="p-3">{percent(step.from_previous)}</td>
                    <td className="p-3">{percent(step.from_visit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="mt-8 text-base font-semibold">Last 14 UTC days</h3>
          {report.days.length === 0 ? (
            <p className="mt-3 text-muted-foreground">No funnel events in the last 14 UTC days.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {report.days.map((day) => (
                <li
                  key={`${day.day}-${day.event_name}`}
                  className="flex flex-wrap gap-x-4 gap-y-1 py-2 text-sm"
                >
                  <span className="w-28">{day.day}</span>
                  <span className="min-w-36">{EVENT_LABELS[day.event_name] ?? day.event_name}</span>
                  <span>{day.people} people</span>
                  <span className="text-muted-foreground">{day.events} events</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
