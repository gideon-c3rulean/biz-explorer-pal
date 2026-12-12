CREATE OR REPLACE FUNCTION public.select_explee_customer_type(p_token_hash text, p_customer_type text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.explee_onboarding_sessions%ROWTYPE;
BEGIN
  IF p_customer_type NOT IN ('broker', 'private_seller') THEN RAISE EXCEPTION 'Invalid customer type'; END IF;
  SELECT * INTO s FROM public.explee_onboarding_sessions WHERE token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND OR s.status <> 'active' OR s.expires_at <= now() THEN
    RAISE EXCEPTION 'Onboarding session expired or unavailable';
  END IF;
  UPDATE public.explee_onboarding_sessions
    SET customer_type = p_customer_type,
        payload = CASE WHEN customer_type IS DISTINCT FROM p_customer_type THEN '{}'::jsonb ELSE payload END,
        last_seen_at = now()
    WHERE id = s.id;
  INSERT INTO public.explee_funnel_events(session_id, user_id, event_name, customer_type, country, source)
    VALUES(s.id, s.user_id, 'customer_type_selected', p_customer_type, s.country, s.source);
  RETURN s.id;
END;
$$;
REVOKE ALL ON FUNCTION public.select_explee_customer_type(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.select_explee_customer_type(text, text) TO service_role;