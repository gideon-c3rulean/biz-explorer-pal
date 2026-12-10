ALTER TABLE public.purchases ADD COLUMN currency text;
CREATE TABLE public.payment_events (event_id text PRIMARY KEY,session_id text NOT NULL,user_id uuid NOT NULL,currency text NOT NULL,amount_minor bigint NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.payment_events TO authenticated;
GRANT ALL ON public.payment_events TO service_role;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own payment events" ON public.payment_events FOR SELECT TO authenticated USING (user_id=(select auth.uid()));
CREATE INDEX payment_events_user_created_idx ON public.payment_events(user_id,created_at DESC);
CREATE FUNCTION public.apply_verified_checkout(p_event_id text,p_session_id text,p_user_id uuid,p_plan_code text,p_kind text,p_standard integer,p_boosted integer,p_amount integer,p_currency text,p_subscription_id text,p_customer_id text,p_period_end timestamptz) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inserted_id uuid;
BEGIN
 IF p_standard<0 OR p_boosted<0 OR p_amount<0 OR p_kind NOT IN ('sub','pack','single') THEN RAISE EXCEPTION 'Invalid verified payment'; END IF;
 INSERT INTO public.payment_events(event_id,session_id,user_id,currency,amount_minor) VALUES(p_event_id,p_session_id,p_user_id,p_currency,p_amount) ON CONFLICT(event_id) DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.purchases(user_id,stripe_session_id,type,plan_code,amount_cents,status,currency) VALUES(p_user_id,p_session_id,CASE WHEN p_kind='sub' THEN 'subscription'::public.purchase_type ELSE 'ad_pack'::public.purchase_type END,p_plan_code,p_amount,'paid',p_currency) ON CONFLICT(stripe_session_id) DO NOTHING RETURNING id INTO inserted_id;
 IF inserted_id IS NULL THEN RETURN false; END IF;
 IF p_kind='sub' THEN
 IF p_subscription_id IS NULL THEN RAISE EXCEPTION 'Subscription identifier required'; END IF;
 INSERT INTO public.subscriptions(user_id,stripe_subscription_id,stripe_customer_id,plan_code,status,standard_quota,boosted_quota,current_period_end) VALUES(p_user_id,p_subscription_id,p_customer_id,p_plan_code,'active',p_standard,p_boosted,p_period_end) ON CONFLICT(stripe_subscription_id) DO UPDATE SET status='active',standard_quota=p_standard,boosted_quota=p_boosted,current_period_end=p_period_end,updated_at=now();
 END IF;
 INSERT INTO public.ad_credits(user_id,standard_remaining,boosted_remaining) VALUES(p_user_id,p_standard,p_boosted) ON CONFLICT(user_id) DO UPDATE SET standard_remaining=ad_credits.standard_remaining+excluded.standard_remaining,boosted_remaining=ad_credits.boosted_remaining+excluded.boosted_remaining,updated_at=now();
 RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.apply_verified_checkout(text,text,uuid,text,text,integer,integer,integer,text,text,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_verified_checkout(text,text,uuid,text,text,integer,integer,integer,text,text,text,timestamptz) TO service_role;