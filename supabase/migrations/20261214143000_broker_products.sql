-- Deal Pack, data room and valuation widget. Network pricing is not a self-serve product.
CREATE TABLE IF NOT EXISTS public.deal_pack_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  stripe_session_id text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id)
);
CREATE TABLE IF NOT EXISTS public.broker_addons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  code text NOT NULL CHECK (code IN ('data_room_monthly', 'valuation_widget_monthly')),
  stripe_subscription_id text NOT NULL UNIQUE,
  status text NOT NULL,
  pending_provider_cancel boolean NOT NULL DEFAULT false,
  current_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, code)
);
CREATE TABLE IF NOT EXISTS public.seller_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_id uuid NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  industry text NOT NULL,
  profit_minor bigint NOT NULL,
  range_low bigint NOT NULL,
  range_high bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.data_room_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  file_name text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.data_room_nda_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  signer_name text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, user_id)
);
CREATE TABLE IF NOT EXISTS public.data_room_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.data_room_documents(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL,
  viewed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.deal_pack_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.broker_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_room_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_room_nda_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_room_views ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.deal_pack_entitlements, public.broker_addons, public.seller_leads, public.data_room_documents, public.data_room_nda_acceptances, public.data_room_views FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.deal_pack_entitlements, public.broker_addons, public.seller_leads, public.data_room_documents, public.data_room_nda_acceptances, public.data_room_views TO service_role;

INSERT INTO storage.buckets (id, name, public)
VALUES ('data-room', 'data-room', false)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.broker_plan_is_active(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE user_id=p_user_id AND entitlement_model='slots'
      AND plan_code IN ('broker_solo_monthly','broker_growth_monthly','broker_scale_monthly')
      AND status IN ('active','canceled','cancelled') AND current_period_end>now()
  );
$$;
REVOKE ALL ON FUNCTION public.broker_plan_is_active(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.broker_plan_is_active(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.broker_addon_is_active(p_user_id uuid, p_code text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.broker_plan_is_active(p_user_id) AND EXISTS (
    SELECT 1 FROM public.broker_addons
    WHERE user_id=p_user_id AND code=p_code AND status IN ('active','canceled','cancelled')
      AND current_period_end>now()
  );
$$;
REVOKE ALL ON FUNCTION public.broker_addon_is_active(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.broker_addon_is_active(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.has_deal_pack(p_listing_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.deal_pack_entitlements e
    JOIN public.listings l ON l.id=e.listing_id
    WHERE e.listing_id=p_listing_id AND l.owner_id=auth.uid()
  );
$$;
REVOKE ALL ON FUNCTION public.has_deal_pack(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_deal_pack(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.broker_entitlements() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); plan text; active boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT s.plan_code, public.broker_plan_is_active(uid) INTO plan, active
  FROM public.subscriptions s WHERE s.user_id=uid AND s.entitlement_model='slots' ORDER BY s.created_at DESC LIMIT 1;
  RETURN jsonb_build_object(
    'planCode', plan,
    'planActive', coalesce(active, false),
    'addons', coalesce((SELECT jsonb_agg(code) FROM public.broker_addons WHERE user_id=uid AND status IN ('active','canceled','cancelled') AND current_period_end>now()), '[]'::jsonb),
    'dealPackListingIds', coalesce((SELECT jsonb_agg(listing_id) FROM public.deal_pack_entitlements WHERE user_id=uid), '[]'::jsonb)
  );
END; $$;
REVOKE ALL ON FUNCTION public.broker_entitlements() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.broker_entitlements() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.apply_broker_product(p_data jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  code text:=p_data->>'plan_code'; amount integer:=(p_data->>'amount')::integer; currency text:=p_data->>'currency';
  uid uuid:=(p_data->>'user_id')::uuid; listing uuid:=nullif(p_data->>'listing_id','')::uuid;
  approved integer[]; inserted uuid;
BEGIN
  IF currency<>'AUD' OR amount IS NULL OR amount<0 THEN RAISE EXCEPTION 'Invalid catalogue payment'; END IF;
  approved:=CASE code
    WHEN 'deal_pack' THEN ARRAY[14900,16390]
    WHEN 'data_room_monthly' THEN ARRAY[4900,5390]
    WHEN 'valuation_widget_monthly' THEN ARRAY[7900,8690]
    ELSE NULL END;
  IF approved IS NULL OR NOT (amount=ANY(approved)) THEN RAISE EXCEPTION 'Invalid catalogue payment'; END IF;
  IF NOT public.broker_plan_is_active(uid) THEN RAISE EXCEPTION 'An active broker plan is required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('commerce:'||uid::text,0));
  INSERT INTO public.payment_events(event_id,session_id,user_id,currency,amount_minor)
  VALUES(p_data->>'event_id',p_data->>'session_id',uid,currency,amount) ON CONFLICT(event_id) DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.purchases(user_id,stripe_session_id,type,plan_code,amount_cents,status,currency)
  VALUES(uid,p_data->>'session_id',CASE WHEN p_data->>'kind'='sub' THEN 'subscription'::public.purchase_type ELSE 'ad_pack'::public.purchase_type END,code,amount,'paid',currency)
  ON CONFLICT(stripe_session_id) DO NOTHING RETURNING id INTO inserted;
  IF inserted IS NULL THEN RETURN false; END IF;
  IF code='deal_pack' THEN
    IF p_data->>'kind'<>'single' OR (p_data->>'standard')::integer<>1 OR (p_data->>'boosted')::integer<>0 OR listing IS NULL THEN RAISE EXCEPTION 'Invalid catalogue payment'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.listings WHERE id=listing AND owner_id=uid) THEN RAISE EXCEPTION 'Listing not found'; END IF;
    INSERT INTO public.deal_pack_entitlements(user_id,listing_id,stripe_session_id) VALUES(uid,listing,p_data->>'session_id');
  ELSE
    IF p_data->>'kind'<>'sub' OR (p_data->>'standard')::integer<>0 OR (p_data->>'boosted')::integer<>0 OR p_data->>'subscription_id' IS NULL OR p_data->>'period_end' IS NULL THEN RAISE EXCEPTION 'Invalid catalogue payment'; END IF;
    INSERT INTO public.broker_addons(user_id,code,stripe_subscription_id,status,current_period_end)
    VALUES(uid,code,p_data->>'subscription_id','active',(p_data->>'period_end')::timestamptz)
    ON CONFLICT (user_id, code) DO UPDATE SET stripe_subscription_id=excluded.stripe_subscription_id,status='active',current_period_end=excluded.current_period_end,updated_at=now();
  END IF;
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.apply_broker_product(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_broker_product(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.sync_broker_addon(p_subscription_id text, p_code text, p_user_id uuid, p_status text, p_period_end timestamptz) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  UPDATE public.broker_addons SET status=p_status, current_period_end=p_period_end, updated_at=now()
  WHERE stripe_subscription_id=p_subscription_id AND code=p_code AND user_id=p_user_id;
  RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.sync_broker_addon(text, text, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_broker_addon(text, text, uuid, text, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.end_broker_addons(p_user_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ids jsonb;
BEGIN
  UPDATE public.broker_addons SET status='cancelled', current_period_end=least(coalesce(current_period_end,now()),now()), pending_provider_cancel=true, updated_at=now()
  WHERE user_id=p_user_id AND status IN ('active','canceled','cancelled') AND current_period_end>now();
  SELECT coalesce(jsonb_agg(stripe_subscription_id), '[]'::jsonb) INTO ids FROM public.broker_addons
  WHERE user_id=p_user_id AND pending_provider_cancel;
  RETURN ids;
END; $$;
REVOKE ALL ON FUNCTION public.end_broker_addons(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.end_broker_addons(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.mark_addon_provider_cancelled(p_subscription_id text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  UPDATE public.broker_addons SET pending_provider_cancel=false, updated_at=now() WHERE stripe_subscription_id=p_subscription_id;
  RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.mark_addon_provider_cancelled(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_addon_provider_cancelled(text) TO service_role;

CREATE OR REPLACE FUNCTION public.apply_commerce_event(p_data jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE applied boolean;
BEGIN
  IF p_data->>'plan_code' IN ('deal_pack','data_room_monthly','valuation_widget_monthly') THEN
    applied:=public.apply_broker_product(p_data);
  ELSE
    applied:=public.apply_verified_checkout(p_data->>'event_id',p_data->>'session_id',(p_data->>'user_id')::uuid,p_data->>'plan_code',p_data->>'kind',(p_data->>'standard')::integer,(p_data->>'boosted')::integer,(p_data->>'amount')::integer,p_data->>'currency',p_data->>'subscription_id',p_data->>'customer_id',(p_data->>'period_end')::timestamptz,(p_data->>'explee_session_id')::uuid);
  END IF;
  IF p_data->>'payment_intent_id' IS NOT NULL THEN UPDATE public.purchases SET payment_intent_id=p_data->>'payment_intent_id' WHERE stripe_session_id=p_data->>'session_id' AND user_id=(p_data->>'user_id')::uuid; END IF;
  IF coalesce((p_data->>'refunded')::boolean,false) THEN PERFORM public.apply_listing_refund((p_data->>'event_id')||':refund',p_data->>'payment_intent_id');
  ELSIF p_data->>'explee_session_id' IS NOT NULL AND p_data->>'plan_code'='private_listing_180d' THEN PERFORM public.fulfil_paid_explee_listing((p_data->>'explee_session_id')::uuid); END IF;
  RETURN applied;
END; $$;

CREATE OR REPLACE FUNCTION public.apply_subscription_snapshot(p_event_id text,p_created bigint,p_subscription_id text,p_plan_code text,p_status text,p_period_end timestamptz,p_cancel boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.subscriptions%rowtype; slots integer; seats integer; still_paid boolean;
BEGIN
 SELECT * INTO s FROM public.subscriptions WHERE stripe_subscription_id=p_subscription_id FOR UPDATE;
 IF NOT FOUND OR s.entitlement_model<>'slots' THEN RETURN false; END IF;
 IF p_created<s.provider_event_created THEN RETURN false; END IF;
 slots:=CASE p_plan_code WHEN 'broker_solo_monthly' THEN 5 WHEN 'broker_growth_monthly' THEN 15 WHEN 'broker_scale_monthly' THEN 40 ELSE NULL END;
 seats:=CASE p_plan_code WHEN 'broker_solo_monthly' THEN 1 WHEN 'broker_growth_monthly' THEN 3 WHEN 'broker_scale_monthly' THEN 10 ELSE NULL END;
 IF slots IS NULL THEN RAISE EXCEPTION 'Unknown broker product'; END IF;
 INSERT INTO public.payment_events(event_id,session_id,user_id,currency,amount_minor) VALUES(p_event_id,'subscription:'||p_subscription_id,s.user_id,'AUD',0) ON CONFLICT(event_id) DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.subscriptions SET plan_code=p_plan_code,status=p_status,standard_quota=slots,seat_limit=seats,current_period_end=p_period_end,cancel_at_period_end=p_cancel,provider_event_created=p_created,updated_at=now() WHERE id=s.id;
 still_paid:=p_status IN ('active','canceled','cancelled') AND p_period_end>now();
 IF still_paid THEN
  UPDATE public.listings SET expires_at=p_period_end WHERE entitlement_model='slots' AND (owner_id=s.user_id OR owner_id IN (SELECT m.user_id FROM public.organisation_members m JOIN public.organisations o ON o.id=m.organisation_id WHERE o.owner_id=s.user_id));
 ELSE
  UPDATE public.listings SET expires_at=least(coalesce(expires_at,now()),now()) WHERE entitlement_model='slots' AND (owner_id=s.user_id OR owner_id IN (SELECT m.user_id FROM public.organisation_members m JOIN public.organisations o ON o.id=m.organisation_id WHERE o.owner_id=s.user_id));
 END IF;
 RETURN true;
END; $$;
