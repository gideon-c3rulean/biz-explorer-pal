-- First-party funnel events. Inserts run only from server handlers with the service role.
-- Authenticated reads require has_role(admin). Apply this migration before publishing
-- the app version that records these events.
-- valuation_started, valuation_completed and lead_captured are reserved for the valuation
-- page. That page should call the shared track() helper with no props (no profit, price,
-- name, phone or email).

CREATE TABLE public.funnel_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name text NOT NULL CHECK (event_name IN (
    'visit',
    'valuation_started',
    'valuation_completed',
    'lead_captured',
    'signup_completed',
    'first_listing_created',
    'checkout_started',
    'paid'
  )),
  anonymous_id text CHECK (
    anonymous_id IS NULL OR anonymous_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  ),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  props jsonb NOT NULL DEFAULT '{}'::jsonb,
  path text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  referrer text,
  country text,
  stripe_event_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT funnel_events_props_object CHECK (jsonb_typeof(props) = 'object' AND octet_length(props::text) <= 2000),
  CONSTRAINT funnel_events_no_email CHECK (
    position('@' IN props::text) = 0
    AND position('@' IN coalesce(path, '')) = 0
    AND position('@' IN coalesce(utm_source, '')) = 0
    AND position('@' IN coalesce(utm_medium, '')) = 0
    AND position('@' IN coalesce(utm_campaign, '')) = 0
    AND position('@' IN coalesce(referrer, '')) = 0
  ),
  CONSTRAINT funnel_events_country CHECK (country IS NULL OR country ~ '^[A-Z]{2}$'),
  CONSTRAINT funnel_events_stripe_scope CHECK (
    (event_name = 'paid' AND stripe_event_id IS NOT NULL)
    OR (event_name <> 'paid' AND stripe_event_id IS NULL)
  )
);

CREATE INDEX funnel_events_anon_created_idx ON public.funnel_events (anonymous_id, created_at DESC);
CREATE INDEX funnel_events_name_created_idx ON public.funnel_events (event_name, created_at DESC);
CREATE INDEX funnel_events_user_created_idx ON public.funnel_events (user_id, created_at DESC);
CREATE UNIQUE INDEX funnel_events_visit_per_day_idx
  ON public.funnel_events (anonymous_id, ((created_at AT TIME ZONE 'UTC')::date))
  WHERE event_name = 'visit' AND anonymous_id IS NOT NULL;
CREATE UNIQUE INDEX funnel_events_signup_once_idx
  ON public.funnel_events (anonymous_id, (props->>'account_type'))
  WHERE event_name = 'signup_completed' AND anonymous_id IS NOT NULL;
CREATE UNIQUE INDEX funnel_events_first_listing_once_idx
  ON public.funnel_events (user_id)
  WHERE event_name = 'first_listing_created' AND user_id IS NOT NULL;

REVOKE ALL ON public.funnel_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.funnel_events TO authenticated;
GRANT ALL ON public.funnel_events TO service_role;
ALTER TABLE public.funnel_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY funnel_events_admin_select ON public.funnel_events
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

COMMENT ON TABLE public.funnel_events IS
  'First-party funnel events. No insert policy: only the service role (server handlers) can write. Authenticated reads require an admin role. Props must not contain contact details. Deleting an auth user cascades their identified rows.';

-- Distinct people at each step, plus progression from the previous step and from visit.
-- A person is coalesce(user_id, anonymous_id). Ratios are null when the denominator is zero.
CREATE VIEW public.funnel_step_conversion
WITH (security_invoker = true) AS
WITH people AS (
  SELECT
    coalesce(user_id::text, anonymous_id) AS person,
    bool_or(event_name = 'visit') AS visit,
    bool_or(event_name = 'valuation_started') AS valuation,
    bool_or(event_name = 'lead_captured') AS lead,
    bool_or(event_name = 'signup_completed') AS signup,
    bool_or(event_name = 'first_listing_created') AS first_listing,
    bool_or(event_name = 'checkout_started') AS checkout,
    bool_or(event_name = 'paid') AS paid
  FROM public.funnel_events
  WHERE coalesce(user_id::text, anonymous_id) IS NOT NULL
  GROUP BY 1
),
totals AS (
  SELECT
    count(*) FILTER (WHERE visit)::bigint AS visit_people,
    count(*) FILTER (WHERE valuation)::bigint AS valuation_people,
    count(*) FILTER (WHERE lead)::bigint AS lead_people,
    count(*) FILTER (WHERE signup)::bigint AS signup_people,
    count(*) FILTER (WHERE first_listing)::bigint AS listing_people,
    count(*) FILTER (WHERE checkout)::bigint AS checkout_people,
    count(*) FILTER (WHERE paid)::bigint AS paid_people,
    count(*) FILTER (WHERE visit AND valuation)::bigint AS visit_valuation,
    count(*) FILTER (WHERE valuation AND lead)::bigint AS valuation_lead,
    count(*) FILTER (WHERE lead AND signup)::bigint AS lead_signup,
    count(*) FILTER (WHERE signup AND first_listing)::bigint AS signup_listing,
    count(*) FILTER (WHERE first_listing AND checkout)::bigint AS listing_checkout,
    count(*) FILTER (WHERE checkout AND paid)::bigint AS checkout_paid,
    count(*) FILTER (WHERE visit AND lead)::bigint AS visit_lead,
    count(*) FILTER (WHERE visit AND signup)::bigint AS visit_signup,
    count(*) FILTER (WHERE visit AND first_listing)::bigint AS visit_listing,
    count(*) FILTER (WHERE visit AND checkout)::bigint AS visit_checkout,
    count(*) FILTER (WHERE visit AND paid)::bigint AS visit_paid
  FROM people
)
SELECT step.step_order, step.step, step.people, step.from_previous, step.from_visit
FROM totals
CROSS JOIN LATERAL (VALUES
  (1, 'visit'::text, visit_people, NULL::numeric, NULL::numeric),
  (2, 'valuation', valuation_people,
    CASE WHEN visit_people = 0 THEN NULL ELSE round(visit_valuation::numeric / visit_people, 4) END,
    CASE WHEN visit_people = 0 THEN NULL ELSE round(visit_valuation::numeric / visit_people, 4) END),
  (3, 'lead', lead_people,
    CASE WHEN valuation_people = 0 THEN NULL ELSE round(valuation_lead::numeric / valuation_people, 4) END,
    CASE WHEN visit_people = 0 THEN NULL ELSE round(visit_lead::numeric / visit_people, 4) END),
  (4, 'signup', signup_people,
    CASE WHEN lead_people = 0 THEN NULL ELSE round(lead_signup::numeric / lead_people, 4) END,
    CASE WHEN visit_people = 0 THEN NULL ELSE round(visit_signup::numeric / visit_people, 4) END),
  (5, 'first_listing', listing_people,
    CASE WHEN signup_people = 0 THEN NULL ELSE round(signup_listing::numeric / signup_people, 4) END,
    CASE WHEN visit_people = 0 THEN NULL ELSE round(visit_listing::numeric / visit_people, 4) END),
  (6, 'checkout', checkout_people,
    CASE WHEN listing_people = 0 THEN NULL ELSE round(listing_checkout::numeric / listing_people, 4) END,
    CASE WHEN visit_people = 0 THEN NULL ELSE round(visit_checkout::numeric / visit_people, 4) END),
  (7, 'paid', paid_people,
    CASE WHEN checkout_people = 0 THEN NULL ELSE round(checkout_paid::numeric / checkout_people, 4) END,
    CASE WHEN visit_people = 0 THEN NULL ELSE round(visit_paid::numeric / visit_people, 4) END)
) AS step(step_order, step, people, from_previous, from_visit);

CREATE VIEW public.funnel_daily_counts
WITH (security_invoker = true) AS
SELECT
  (created_at AT TIME ZONE 'UTC')::date AS day,
  event_name,
  count(*)::bigint AS events,
  count(DISTINCT coalesce(user_id::text, anonymous_id))::bigint AS people
FROM public.funnel_events
GROUP BY 1, 2;

REVOKE ALL ON public.funnel_step_conversion FROM PUBLIC, anon;
REVOKE ALL ON public.funnel_daily_counts FROM PUBLIC, anon;
GRANT SELECT ON public.funnel_step_conversion TO authenticated, service_role;
GRANT SELECT ON public.funnel_daily_counts TO authenticated, service_role;

COMMENT ON VIEW public.funnel_step_conversion IS
  'Admin funnel: visit, valuation_started, lead_captured, signup_completed, first_listing_created, checkout_started, paid. from_previous is people who also did the previous step, divided by people at the previous step. from_visit is the same against visit. security_invoker so row level security on funnel_events still applies.';
COMMENT ON VIEW public.funnel_daily_counts IS
  'UTC-day counts of funnel events and distinct people. security_invoker so row level security on funnel_events still applies.';
