CREATE UNIQUE INDEX IF NOT EXISTS explee_one_account_created_event_per_user
  ON public.explee_funnel_events (user_id)
  WHERE event_name = 'account_created' AND user_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.link_explee_session(
  p_token_hash text,
  p_user_id uuid,
  p_expected_customer_type text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s public.explee_onboarding_sessions%ROWTYPE;
  v_is_new_account boolean;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'Authenticated customer required'; END IF;
  SELECT (created_at >= now() - interval '15 minutes') INTO v_is_new_account
    FROM auth.users WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Customer account unavailable'; END IF;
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
  IF v_is_new_account AND NOT EXISTS (
    SELECT 1 FROM public.explee_funnel_events
    WHERE user_id = p_user_id AND event_name = 'account_created'
  ) THEN
    INSERT INTO public.explee_funnel_events(session_id, user_id, event_name, customer_type, country, source)
      VALUES(s.id, p_user_id, 'account_created', s.customer_type, s.country, s.source)
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN s.id;
END;
$$;
REVOKE ALL ON FUNCTION public.link_explee_session(text, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_explee_session(text, uuid, text) TO service_role;