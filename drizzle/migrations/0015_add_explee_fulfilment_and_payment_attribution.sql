ALTER TABLE public.explee_onboarding_sessions ADD COLUMN IF NOT EXISTS fulfilled_listing_id uuid;
COMMENT ON COLUMN public.explee_onboarding_sessions.fulfilled_listing_id IS 'Set by atomic seller fulfilment; prevents duplicate listings on retry.';

CREATE OR REPLACE FUNCTION public.publish_explee_private_listing(p_token_hash text, p_slug text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.explee_onboarding_sessions%ROWTYPE;
  v_uid uuid := auth.uid();
  v_input jsonb;
  v_generated jsonb;
  v_listing_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO s FROM public.explee_onboarding_sessions WHERE token_hash = p_token_hash AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND OR s.customer_type <> 'private_seller' THEN RAISE EXCEPTION 'Seller onboarding session not found'; END IF;
  IF s.fulfilled_listing_id IS NOT NULL THEN RETURN s.fulfilled_listing_id; END IF;
  IF s.status <> 'active' OR s.expires_at <= now() THEN RAISE EXCEPTION 'Onboarding session expired or unavailable'; END IF;
  IF s.payload->'privateSeller'->>'vendorApprovedAt' IS NULL THEN RAISE EXCEPTION 'Approve the listing preview before publication'; END IF;
  v_input := s.payload->'privateSeller'->'listingInput';
  v_generated := s.payload->'privateSeller'->'generatedListing';
  IF v_input IS NULL OR v_generated IS NULL THEN RAISE EXCEPTION 'Complete the listing preview before publication'; END IF;
  SELECT public.create_listing_with_credit(
    v_generated->>'title', p_slug, v_generated->>'seoDescription', v_generated->>'description',
    v_input->>'industry', NULL, (v_input->>'askingPriceCents')::bigint,
    v_input->>'locationCity', v_input->>'locationState', NULL, false, false, '{}'::text[],
    v_input->>'country', coalesce((v_input->>'isConfidential')::boolean, false),
    v_input->>'businessName', v_input->>'description',
    (v_input->>'revenueCents')::bigint, (v_input->>'ebitdaCents')::bigint,
    (v_input->>'employees')::integer, (v_input->>'establishedYear')::integer
  ) INTO v_listing_id;
  UPDATE public.explee_onboarding_sessions
    SET fulfilled_listing_id = v_listing_id, status = 'completed', completed_at = now(), last_seen_at = now()
    WHERE id = s.id;
  INSERT INTO public.explee_funnel_events(session_id, user_id, event_name, customer_type, country, source)
    VALUES(s.id, v_uid, 'listing_published', 'private_seller', s.country, s.source),
          (s.id, v_uid, 'onboarding_completed', 'private_seller', s.country, s.source);
  RETURN v_listing_id;
END;
$$;
REVOKE ALL ON FUNCTION public.publish_explee_private_listing(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_explee_private_listing(text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.apply_verified_checkout(
  p_event_id text, p_session_id text, p_user_id uuid, p_plan_code text, p_kind text,
  p_standard integer, p_boosted integer, p_amount integer, p_currency text,
  p_subscription_id text, p_customer_id text, p_period_end timestamptz,
  p_explee_session_id uuid
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_applied boolean;
  s public.explee_onboarding_sessions%ROWTYPE;
BEGIN
  SELECT public.apply_verified_checkout(
    p_event_id, p_session_id, p_user_id, p_plan_code, p_kind, p_standard,
    p_boosted, p_amount, p_currency, p_subscription_id, p_customer_id, p_period_end
  ) INTO v_applied;
  IF v_applied AND p_explee_session_id IS NOT NULL THEN
    SELECT * INTO s FROM public.explee_onboarding_sessions WHERE id = p_explee_session_id AND user_id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Explee session does not belong to the paid account'; END IF;
    INSERT INTO public.explee_funnel_events(session_id, user_id, event_name, customer_type, country, source, properties)
      VALUES(s.id, p_user_id, 'payment_succeeded', s.customer_type, s.country, s.source, jsonb_build_object('provider_event_id', p_event_id, 'product', p_plan_code));
    IF p_kind = 'sub' THEN
      INSERT INTO public.explee_funnel_events(session_id, user_id, event_name, customer_type, country, source, properties)
        VALUES(s.id, p_user_id, 'subscription_activated', s.customer_type, s.country, s.source, jsonb_build_object('provider_event_id', p_event_id, 'product', p_plan_code));
    END IF;
  END IF;
  RETURN v_applied;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_verified_checkout(text,text,uuid,text,text,integer,integer,integer,text,text,text,timestamptz,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_verified_checkout(text,text,uuid,text,text,integer,integer,integer,text,text,text,timestamptz,uuid) TO service_role;