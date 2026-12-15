-- Public instant-valuation leads.
-- Anonymous and signed-in browsers cannot read or write these tables.
-- Inserts happen only in the server function, which uses the service role.
-- Admins can read leads and results. Rate-limit rows stay service-role only.

CREATE TABLE public.valuation_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 255),
  email_normalized text NOT NULL CHECK (email_normalized = lower(trim(email)) AND char_length(email_normalized) BETWEEN 3 AND 255),
  role text NOT NULL CHECK (role IN ('broker', 'owner')),
  consent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valuation_leads_email_normalized_key UNIQUE (email_normalized)
);

CREATE TABLE public.valuation_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.valuation_leads(id) ON DELETE CASCADE,
  industry text NOT NULL CHECK (char_length(industry) BETWEEN 1 AND 80),
  country text NOT NULL CHECK (char_length(country) BETWEEN 2 AND 80),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  revenue numeric NOT NULL CHECK (revenue > 0 AND revenue <= 1000000000000000),
  earnings numeric NOT NULL CHECK (earnings > 0 AND earnings <= 1000000000000000),
  earnings_basis text NOT NULL CHECK (earnings_basis IN ('ebitda', 'sde')),
  years_trading numeric NOT NULL CHECK (years_trading >= 0 AND years_trading <= 100),
  factors jsonb NOT NULL,
  multiple_low numeric NOT NULL CHECK (multiple_low > 0),
  multiple_high numeric NOT NULL CHECK (multiple_high >= multiple_low),
  value_low numeric NOT NULL CHECK (value_low > 0),
  value_high numeric NOT NULL CHECK (value_high >= value_low),
  reasoning text NOT NULL CHECK (char_length(reasoning) BETWEEN 40 AND 900),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.valuation_rate_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip_hash text NOT NULL CHECK (char_length(ip_hash) BETWEEN 8 AND 80),
  email_normalized text NOT NULL CHECK (char_length(email_normalized) BETWEEN 3 AND 255),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX valuation_rate_events_ip_created_idx
  ON public.valuation_rate_events (ip_hash, created_at DESC);
CREATE INDEX valuation_rate_events_email_created_idx
  ON public.valuation_rate_events (email_normalized, created_at DESC);
CREATE INDEX valuation_results_lead_idx
  ON public.valuation_results (lead_id);

ALTER TABLE public.valuation_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.valuation_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.valuation_rate_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.valuation_leads FORCE ROW LEVEL SECURITY;
ALTER TABLE public.valuation_results FORCE ROW LEVEL SECURITY;
ALTER TABLE public.valuation_rate_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.valuation_leads, public.valuation_results, public.valuation_rate_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.valuation_leads, public.valuation_results, public.valuation_rate_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.valuation_rate_events_id_seq TO service_role;
GRANT SELECT ON public.valuation_leads, public.valuation_results TO authenticated;

CREATE POLICY valuation_leads_admin_read
  ON public.valuation_leads
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY valuation_results_admin_read
  ON public.valuation_results
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

COMMENT ON TABLE public.valuation_leads IS
  'Emails captured before an instant indicative valuation is shown. Service role writes; admins may read.';
COMMENT ON TABLE public.valuation_results IS
  'Indicative valuation runs. Share pages are served by a server function that projects the public columns only.';
COMMENT ON TABLE public.valuation_rate_events IS
  'Hashed IP and normalised email timestamps for the hourly valuation limit. Service role only.';
