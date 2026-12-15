-- One free Deal Pack credit per account. Reads are owner-scoped. Writes stay in security-definer functions.
CREATE TABLE IF NOT EXISTS public.deal_pack_credits (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  granted_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz,
  listing_id uuid REFERENCES public.listings(id) ON DELETE SET NULL
);
ALTER TABLE public.deal_pack_credits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deal_pack_credits_select_own ON public.deal_pack_credits;
CREATE POLICY deal_pack_credits_select_own ON public.deal_pack_credits
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());
REVOKE ALL ON public.deal_pack_credits FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.deal_pack_credits TO authenticated;
GRANT ALL ON public.deal_pack_credits TO service_role;

CREATE TABLE IF NOT EXISTS public.deal_pack_generation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  listing_id uuid NOT NULL,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS deal_pack_generation_events_user_created
  ON public.deal_pack_generation_events (user_id, created_at DESC);
ALTER TABLE public.deal_pack_generation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.deal_pack_generation_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.deal_pack_generation_events TO service_role;

INSERT INTO public.deal_pack_credits (user_id)
SELECT id FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.grant_deal_pack_credit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.deal_pack_credits (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.grant_deal_pack_credit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS grant_deal_pack_credit ON auth.users;
CREATE TRIGGER grant_deal_pack_credit
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.grant_deal_pack_credit();

CREATE OR REPLACE FUNCTION public.my_deal_pack_credit()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  credit public.deal_pack_credits%ROWTYPE;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  INSERT INTO public.deal_pack_credits (user_id) VALUES (uid) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO credit FROM public.deal_pack_credits WHERE user_id = uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'No free Deal Pack credit'; END IF;
  RETURN jsonb_build_object('granted_at', credit.granted_at, 'used_at', credit.used_at, 'listing_id', credit.listing_id);
END;
$$;
REVOKE ALL ON FUNCTION public.my_deal_pack_credit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_deal_pack_credit() TO authenticated, service_role;

-- Predicate matches claimFreeDealPackCredit. The row lock makes concurrent claims bind one listing.
CREATE OR REPLACE FUNCTION public.consume_free_deal_pack_credit(p_listing_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  credit public.deal_pack_credits%ROWTYPE;
  fresh boolean := false;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_listing_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.listings WHERE id = p_listing_id AND owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users WHERE id = uid AND email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Confirm your email before the free Deal Pack can be used.';
  END IF;
  IF public.broker_plan_is_active(uid) THEN
    RAISE EXCEPTION 'An active Solo, Growth or Scale plan buys Deal Packs. The free credit is not used.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('deal-pack-credit:' || uid::text, 0));
  INSERT INTO public.deal_pack_credits (user_id) VALUES (uid) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO credit FROM public.deal_pack_credits WHERE user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No free Deal Pack credit'; END IF;

  IF credit.listing_id IS NOT NULL AND credit.listing_id <> p_listing_id THEN
    RAISE EXCEPTION 'Your free Deal Pack has been used.';
  END IF;
  IF credit.used_at IS NOT NULL AND credit.listing_id IS DISTINCT FROM p_listing_id THEN
    RAISE EXCEPTION 'Your free Deal Pack has been used.';
  END IF;

  IF credit.used_at IS NULL OR credit.listing_id IS NULL THEN
    UPDATE public.deal_pack_credits
    SET used_at = COALESCE(used_at, now()), listing_id = p_listing_id
    WHERE user_id = uid
      AND (listing_id IS NULL OR listing_id = p_listing_id)
      AND (used_at IS NULL OR listing_id = p_listing_id);
    IF NOT FOUND THEN RAISE EXCEPTION 'Your free Deal Pack has been used.'; END IF;
    fresh := credit.used_at IS NULL;
  END IF;

  RETURN jsonb_build_object('ok', true, 'listing_id', p_listing_id, 'freshly_consumed', fresh);
END;
$$;
REVOKE ALL ON FUNCTION public.consume_free_deal_pack_credit(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_free_deal_pack_credit(uuid) TO authenticated, service_role;

-- Hourly cap is DEAL_PACK_GENERATION_HOURLY_LIMIT (10) in src/lib/deal-pack-entitlement.ts.
CREATE OR REPLACE FUNCTION public.reserve_deal_pack_generation(p_listing_id uuid, p_kind text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_listing_id IS NULL OR p_kind IS NULL OR length(p_kind) = 0 OR length(p_kind) > 40 THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('deal-pack-rate:' || uid::text, 0));
  IF (
    SELECT count(*) FROM public.deal_pack_generation_events
    WHERE user_id = uid AND created_at > now() - interval '1 hour'
  ) >= 10 THEN
    RAISE EXCEPTION 'Deal Pack generation is limited to 10 drafts an hour. Try again later.';
  END IF;
  INSERT INTO public.deal_pack_generation_events (user_id, listing_id, kind)
  VALUES (uid, p_listing_id, p_kind);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.reserve_deal_pack_generation(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reserve_deal_pack_generation(uuid, text) TO authenticated, service_role;

-- Let the shared funnel accept the two Deal Pack events. Safe to run again.
DO $$
BEGIN
  IF to_regclass('public.funnel_events') IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'funnel_events_event_name_check'
      AND conrelid = 'public.funnel_events'::regclass
  ) THEN
    ALTER TABLE public.funnel_events DROP CONSTRAINT funnel_events_event_name_check;
  END IF;
  ALTER TABLE public.funnel_events ADD CONSTRAINT funnel_events_event_name_check
    CHECK (event_name IN (
      'visit',
      'valuation_started',
      'valuation_completed',
      'lead_captured',
      'signup_completed',
      'first_listing_created',
      'checkout_started',
      'paid',
      'free_deal_pack_used',
      'upsell_viewed'
    ));
END $$;
