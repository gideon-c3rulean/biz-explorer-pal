-- Buyer acquisition criteria (buyer side of the matching network)
CREATE TABLE IF NOT EXISTS public.buyer_criteria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  label text NOT NULL DEFAULT 'My acquisition criteria',
  buyer_type text NOT NULL DEFAULT 'private',
  industries text[] NOT NULL DEFAULT '{}',
  countries text[] NOT NULL DEFAULT '{}',
  locations text[] NOT NULL DEFAULT '{}',
  min_price_cents bigint,
  max_price_cents bigint,
  min_ebitda_cents bigint,
  notes text,
  contact_email text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.buyer_criteria TO authenticated;
GRANT ALL ON public.buyer_criteria TO service_role;
ALTER TABLE public.buyer_criteria ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Buyers manage own criteria" ON public.buyer_criteria;
CREATE POLICY "Buyers manage own criteria" ON public.buyer_criteria
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS buyer_criteria_user_idx ON public.buyer_criteria(user_id);
CREATE INDEX IF NOT EXISTS buyer_criteria_active_idx ON public.buyer_criteria(active);

-- AI-generated assets attached to a listing
CREATE TABLE IF NOT EXISTS public.deal_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  kind text NOT NULL,
  title text,
  content text NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.deal_assets TO authenticated;
GRANT ALL ON public.deal_assets TO service_role;
ALTER TABLE public.deal_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners manage own deal assets" ON public.deal_assets;
CREATE POLICY "Owners manage own deal assets" ON public.deal_assets
  FOR ALL TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

CREATE INDEX IF NOT EXISTS deal_assets_listing_idx ON public.deal_assets(listing_id, kind);

-- Outreach sent from a listing to matched buyers
CREATE TABLE IF NOT EXISTS public.deal_outreach (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  buyer_criteria_id uuid REFERENCES public.buyer_criteria(id) ON DELETE SET NULL,
  buyer_user_id uuid,
  match_score integer NOT NULL DEFAULT 0,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'sent',
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.deal_outreach TO authenticated;
GRANT ALL ON public.deal_outreach TO service_role;
ALTER TABLE public.deal_outreach ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners manage own outreach" ON public.deal_outreach;
CREATE POLICY "Owners manage own outreach" ON public.deal_outreach
  FOR ALL TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Buyers can see outreach sent to them" ON public.deal_outreach;
CREATE POLICY "Buyers can see outreach sent to them" ON public.deal_outreach
  FOR SELECT TO authenticated USING (auth.uid() = buyer_user_id);

CREATE INDEX IF NOT EXISTS deal_outreach_listing_idx ON public.deal_outreach(listing_id);
CREATE INDEX IF NOT EXISTS deal_outreach_buyer_idx ON public.deal_outreach(buyer_user_id);

-- Server-side matching: score active buyer criteria against a listing.
CREATE OR REPLACE FUNCTION public.match_buyers_for_listing(_listing_id uuid)
RETURNS TABLE (
  criteria_id uuid,
  buyer_user_id uuid,
  label text,
  buyer_type text,
  industries text[],
  countries text[],
  min_price_cents bigint,
  max_price_cents bigint,
  notes text,
  score integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH l AS (
    SELECT * FROM public.listings WHERE id = _listing_id AND owner_id = auth.uid()
  )
  SELECT
    b.id,
    b.user_id,
    b.label,
    b.buyer_type,
    b.industries,
    b.countries,
    b.min_price_cents,
    b.max_price_cents,
    b.notes,
    (
      40
      + CASE WHEN cardinality(b.industries) = 0 OR l.industry = ANY(b.industries) THEN 25 ELSE -20 END
      + CASE WHEN cardinality(b.countries) = 0 OR l.country = ANY(b.countries) THEN 15 ELSE -15 END
      + CASE WHEN l.price_cents IS NULL THEN 5
             WHEN (b.min_price_cents IS NULL OR l.price_cents >= b.min_price_cents)
              AND (b.max_price_cents IS NULL OR l.price_cents <= b.max_price_cents) THEN 20 ELSE -15 END
      + CASE WHEN b.min_ebitda_cents IS NULL THEN 0
             WHEN l.ebitda_cents IS NOT NULL AND l.ebitda_cents >= b.min_ebitda_cents THEN 10 ELSE -10 END
    )::int AS score
  FROM public.buyer_criteria b
  CROSS JOIN l
  WHERE b.active
  ORDER BY score DESC
  LIMIT 100;
$$;

REVOKE ALL ON FUNCTION public.match_buyers_for_listing(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.match_buyers_for_listing(uuid) TO authenticated;