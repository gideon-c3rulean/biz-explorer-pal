CREATE OR REPLACE FUNCTION public.mutate_explee_session(
  p_token_hash text,
  p_expected_customer_type text,
  p_payload jsonb,
  p_event_name text,
  p_properties jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE s public.explee_onboarding_sessions%ROWTYPE;
BEGIN
  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'Invalid onboarding payload';
  END IF;
  SELECT * INTO s FROM public.explee_onboarding_sessions WHERE token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND OR s.status <> 'active' OR s.expires_at <= now() THEN
    RAISE EXCEPTION 'Onboarding session expired or unavailable';
  END IF;
  IF p_expected_customer_type IS NOT NULL AND s.customer_type IS DISTINCT FROM p_expected_customer_type THEN
    RAISE EXCEPTION 'Onboarding journey does not match';
  END IF;
  UPDATE public.explee_onboarding_sessions
    SET payload = p_payload, last_seen_at = now()
    WHERE id = s.id;
  INSERT INTO public.explee_funnel_events(session_id, user_id, event_name, customer_type, country, source, properties)
    VALUES(s.id, s.user_id, p_event_name, s.customer_type, s.country, s.source, coalesce(p_properties, '{}'::jsonb));
  RETURN s.id;
END;
$$;
REVOKE ALL ON FUNCTION public.mutate_explee_session(text, text, jsonb, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mutate_explee_session(text, text, jsonb, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.link_explee_session(
  p_token_hash text,
  p_user_id uuid,
  p_expected_customer_type text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE s public.explee_onboarding_sessions%ROWTYPE;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'Authenticated customer required'; END IF;
  SELECT * INTO s FROM public.explee_onboarding_sessions WHERE token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND OR s.status <> 'active' OR s.expires_at <= now() THEN
    RAISE EXCEPTION 'Onboarding session expired or unavailable';
  END IF;
  IF s.customer_type IS DISTINCT FROM p_expected_customer_type THEN
    RAISE EXCEPTION 'Onboarding journey does not match';
  END IF;
  IF s.user_id IS NOT NULL AND s.user_id <> p_user_id THEN
    RAISE EXCEPTION 'Onboarding session already belongs to another account';
  END IF;
  UPDATE public.explee_onboarding_sessions SET user_id = p_user_id, last_seen_at = now() WHERE id = s.id;
  IF s.user_id IS NULL THEN
    INSERT INTO public.explee_funnel_events(session_id, user_id, event_name, customer_type, country, source)
      VALUES(s.id, p_user_id, 'account_created', s.customer_type, s.country, s.source);
  END IF;
  RETURN s.id;
END;
$$;
REVOKE ALL ON FUNCTION public.link_explee_session(text, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_explee_session(text, uuid, text) TO service_role;