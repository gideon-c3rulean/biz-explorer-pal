ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS entitlement_model text NOT NULL DEFAULT 'legacy_credits';
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS seat_limit integer NOT NULL DEFAULT 1;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS provider_event_created bigint NOT NULL DEFAULT 0;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false;
ALTER TABLE public.ad_credits ADD COLUMN IF NOT EXISTS private_remaining integer NOT NULL DEFAULT 0;
ALTER TABLE public.ad_credits ADD COLUMN IF NOT EXISTS legacy_unlimited boolean NOT NULL DEFAULT false;
INSERT INTO public.ad_credits(user_id,standard_remaining,boosted_remaining,legacy_unlimited)
SELECT id,0,0,true FROM auth.users WHERE created_at<'2026-12-12T12:42:00Z' AND email_confirmed_at IS NOT NULL AND lower(email) LIKE '%@utopiacapfin.com'
ON CONFLICT(user_id) DO UPDATE SET legacy_unlimited=true;
COMMENT ON COLUMN public.ad_credits.legacy_unlimited IS 'Snapshot of pre-existing internal entitlement; new registrations never derive unlimited publication from email.';
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS entitlement_model text NOT NULL DEFAULT 'legacy_credits';
ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS fulfilled_listing_id uuid;
ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS payment_intent_id text;
CREATE UNIQUE INDEX IF NOT EXISTS one_current_slot_subscription ON public.subscriptions(user_id) WHERE entitlement_model='slots';
CREATE INDEX IF NOT EXISTS purchases_intent_idx ON public.purchases(payment_intent_id);
COMMENT ON COLUMN public.subscriptions.entitlement_model IS 'Legacy contracts are untouched; new broker products use concurrent active slots.';
COMMENT ON COLUMN public.ad_credits.private_remaining IS 'Unfulfilled, verified 180-day private listing purchases; separate from historical 90-day credits.';

CREATE OR REPLACE FUNCTION public.slot_subscription_owner(p_user uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT s.user_id FROM public.subscriptions s
 WHERE s.entitlement_model='slots' AND (s.user_id=p_user OR s.user_id IN (
 SELECT o.owner_id FROM public.organisations o JOIN public.organisation_members m ON m.organisation_id=o.id WHERE m.user_id=p_user))
 ORDER BY (s.user_id=p_user) DESC, s.created_at DESC LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.slot_subscription_owner(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.enforce_listing_slots() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE payer uuid; s public.subscriptions%rowtype; used integer;
BEGIN
 IF NEW.entitlement_model <> 'slots' OR NEW.status <> 'active' THEN RETURN NEW; END IF;
 payer:=public.slot_subscription_owner(NEW.owner_id);
 IF payer IS NULL THEN RAISE EXCEPTION 'An active broker subscription is required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('slots:'||payer::text,0));
 SELECT * INTO s FROM public.subscriptions WHERE user_id=payer AND entitlement_model='slots' FOR UPDATE;
 IF s.status NOT IN ('active','canceled','cancelled') OR s.current_period_end IS NULL OR s.current_period_end<=now() THEN
 RAISE EXCEPTION 'Your paid subscription is inactive or expired'; END IF;
 SELECT count(*) INTO used FROM public.listings l WHERE l.id<>NEW.id AND l.status='active' AND (l.expires_at IS NULL OR l.expires_at>now())
 AND (l.owner_id=payer OR l.owner_id IN (SELECT m.user_id FROM public.organisation_members m JOIN public.organisations o ON o.id=m.organisation_id WHERE o.owner_id=payer));
 IF used>=s.standard_quota THEN RAISE EXCEPTION 'Active listing capacity reached. Pause another listing or change plan'; END IF;
 NEW.expires_at:=s.current_period_end;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.enforce_listing_slots() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER enforce_active_listing_capacity BEFORE INSERT OR UPDATE OF status ON public.listings FOR EACH ROW EXECUTE FUNCTION public.enforce_listing_slots();

CREATE OR REPLACE FUNCTION public.enforce_firm_seats() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE payer uuid; s public.subscriptions%rowtype; used integer;
BEGIN
 SELECT owner_id INTO payer FROM public.organisations WHERE id=NEW.organisation_id;
 SELECT * INTO s FROM public.subscriptions WHERE user_id=payer AND entitlement_model='slots';
 IF NOT FOUND THEN
   IF EXISTS(SELECT 1 FROM public.subscriptions WHERE user_id=payer AND entitlement_model='legacy_credits') THEN RETURN NEW; END IF;
   IF NEW.user_id=payer THEN RETURN NEW; END IF;
   RAISE EXCEPTION 'A paid multi-user plan is required to add colleagues';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('seats:'||payer::text,0));
 IF s.status NOT IN ('active','canceled','cancelled') OR s.current_period_end IS NULL OR s.current_period_end<=now() THEN RAISE EXCEPTION 'An active subscription is required'; END IF;
 SELECT count(*) INTO used FROM public.organisation_members WHERE organisation_id=NEW.organisation_id AND user_id<>NEW.user_id;
 IF used>=s.seat_limit THEN RAISE EXCEPTION 'User seat limit reached. Remove a colleague or change plan'; END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.enforce_firm_seats() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER enforce_firm_user_seats BEFORE INSERT ON public.organisation_members FOR EACH ROW EXECUTE FUNCTION public.enforce_firm_seats();

CREATE OR REPLACE FUNCTION public.create_listing_with_credit(
  p_title text, p_slug text, p_summary text, p_description text, p_industry text,
  p_price_label text, p_price_cents bigint, p_location_city text, p_location_state text,
  p_image_url text, p_is_franchise boolean, p_boosted boolean, p_images text[],
  p_country text, p_is_confidential boolean, p_confidential_business_name text,
  p_confidential_details text, p_revenue_cents bigint, p_ebitda_cents bigint,
  p_employees integer, p_established_year integer
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_unlimited boolean := false;
  v_std integer;
  v_bst integer;
  v_id uuid;
  v_private integer;
  v_model text := 'legacy_credits';
  v_active boolean := true;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF length(btrim(p_title)) < 2 OR length(p_title) > 180 OR length(btrim(p_slug)) < 2 THEN
    RAISE EXCEPTION 'A valid listing title and URL are required';
  END IF;
  IF p_country NOT IN ('AU','NZ','US','GB','CA','IE','SG','ZA','ID') THEN
    RAISE EXCEPTION 'Unsupported listing country';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('listing-create:'||v_uid::text,0));
  IF public.slot_subscription_owner(v_uid) IS NOT NULL THEN
    v_model:='slots';
    IF p_boosted THEN RAISE EXCEPTION 'Featured placement is not available for new broker products'; END IF;
  ELSE
    SELECT standard_remaining,boosted_remaining,private_remaining INTO v_std,v_bst,v_private FROM public.ad_credits WHERE user_id=v_uid FOR UPDATE;
    SELECT legacy_unlimited INTO v_unlimited FROM public.ad_credits WHERE user_id=v_uid;
    IF coalesce(v_unlimited,false) THEN v_std:=2147483647; v_bst:=2147483647; END IF;
    IF coalesce(v_private,0)>0 THEN v_model:='private_180d';
    ELSIF coalesce(v_std,0)<1 THEN v_active:=false;
    END IF;
    IF p_boosted AND (NOT v_active OR coalesce(v_bst,0)<1) THEN RAISE EXCEPTION 'Insufficient historical boosted credits'; END IF;
  END IF;
  INSERT INTO public.listings (
    owner_id, title, slug, summary, description, industry,
    price_label, price_cents, location_city, location_state,
    image_url, images, is_franchise, boosted, status, expires_at,
    country, is_confidential, revenue_cents, ebitda_cents, employees, established_year,
    standard_credit_consumed_at, boost_credit_consumed_at, entitlement_model
  ) VALUES (
    v_uid, p_title, p_slug, p_summary, p_description, p_industry,
    p_price_label, p_price_cents, p_location_city, p_location_state,
    p_image_url, coalesce(p_images, '{}'), p_is_franchise, p_boosted, CASE WHEN v_active THEN 'active'::public.listing_status ELSE 'draft'::public.listing_status END,
    CASE WHEN NOT v_active THEN NULL WHEN v_model='private_180d' THEN now()+interval '180 days' ELSE now()+interval '90 days' END, p_country, coalesce(p_is_confidential, false),
    p_revenue_cents, p_ebitda_cents, p_employees, p_established_year,
    CASE WHEN v_active THEN now() ELSE NULL END, CASE WHEN p_boosted THEN now() ELSE NULL END, v_model
  ) RETURNING id INTO v_id;
  IF coalesce(p_is_confidential, false) THEN
    INSERT INTO public.listing_confidential(listing_id, business_name, details)
      VALUES(v_id, nullif(btrim(p_confidential_business_name), ''), nullif(btrim(p_confidential_details), ''));
  END IF;
  IF v_active AND v_model='private_180d' THEN
    UPDATE public.ad_credits SET private_remaining=private_remaining-1,updated_at=now() WHERE user_id=v_uid;
    UPDATE public.purchases SET fulfilled_listing_id=v_id WHERE id=(SELECT id FROM public.purchases WHERE user_id=v_uid AND plan_code='private_listing_180d' AND status='paid' AND fulfilled_listing_id IS NULL ORDER BY created_at LIMIT 1 FOR UPDATE);
  ELSIF v_active AND v_model='legacy_credits' AND NOT coalesce(v_unlimited,false) THEN
    UPDATE public.ad_credits SET standard_remaining=standard_remaining-1,boosted_remaining=boosted_remaining-CASE WHEN p_boosted THEN 1 ELSE 0 END,updated_at=now() WHERE user_id=v_uid;
  END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_listing_with_credit(text,text,text,text,text,text,bigint,text,text,text,boolean,boolean,text[],text,boolean,text,text,bigint,bigint,integer,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_listing_with_credit(text,text,text,text,text,text,bigint,text,text,text,boolean,boolean,text[],text,boolean,text,text,bigint,bigint,integer,integer) TO authenticated, service_role;


CREATE OR REPLACE FUNCTION public.set_listing_publication(p_listing_id uuid,p_publish boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); l public.listings%rowtype; priv integer; std integer; model text; until_date timestamptz; unlimited boolean;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('listing-create:'||uid::text,0));
 SELECT * INTO l FROM public.listings WHERE id=p_listing_id AND owner_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Listing not found'; END IF;
 IF NOT p_publish THEN UPDATE public.listings SET status='draft',updated_at=now() WHERE id=l.id; RETURN l.id; END IF;
 IF length(btrim(l.title))<2 OR length(btrim(l.industry))<2 OR length(btrim(coalesce(l.description,'')))<20 THEN RAISE EXCEPTION 'Complete the listing before publication'; END IF;
 model:=l.entitlement_model; until_date:=l.expires_at;
 IF public.slot_subscription_owner(uid) IS NOT NULL THEN model:='slots';
 ELSIF model='slots' THEN RAISE EXCEPTION 'Your paid subscription is required';
 ELSIF l.standard_credit_consumed_at IS NULL OR l.expires_at IS NULL OR l.expires_at<=now() THEN
   SELECT private_remaining,standard_remaining INTO priv,std FROM public.ad_credits WHERE user_id=uid FOR UPDATE;
   SELECT legacy_unlimited INTO unlimited FROM public.ad_credits WHERE user_id=uid;
   IF coalesce(unlimited,false) THEN model:='legacy_credits'; until_date:=now()+interval '90 days';
   ELSIF coalesce(priv,0)>0 THEN
     model:='private_180d'; until_date:=now()+interval '180 days';
     UPDATE public.ad_credits SET private_remaining=private_remaining-1,updated_at=now() WHERE user_id=uid;
     UPDATE public.purchases SET fulfilled_listing_id=l.id WHERE id=(SELECT id FROM public.purchases WHERE user_id=uid AND plan_code='private_listing_180d' AND status='paid' AND fulfilled_listing_id IS NULL ORDER BY created_at LIMIT 1 FOR UPDATE);
   ELSIF coalesce(std,0)>0 AND model<>'private_180d' THEN
     model:='legacy_credits'; until_date:=now()+interval '90 days';
     UPDATE public.ad_credits SET standard_remaining=standard_remaining-1,updated_at=now() WHERE user_id=uid;
   ELSE RAISE EXCEPTION 'Purchase a listing or broker plan before publishing'; END IF;
 END IF;
 UPDATE public.listings SET status='active',entitlement_model=model,expires_at=until_date,standard_credit_consumed_at=coalesce(standard_credit_consumed_at,now()),updated_at=now() WHERE id=l.id;
 RETURN l.id;
END; $$;
REVOKE ALL ON FUNCTION public.set_listing_publication(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_listing_publication(uuid,boolean) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.confirm_listing_import(p_batch_id uuid)
RETURNS uuid[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE b public.listing_import_batches%ROWTYPE; uid uuid := auth.uid(); unlimited boolean; required integer; available integer; r jsonb; lid uuid; ids uuid[] := '{}';
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('listing-import:' || uid::text, 0));
 SELECT * INTO b FROM public.listing_import_batches WHERE id=p_batch_id AND user_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Import not found'; END IF;
 IF b.status='committed' THEN RETURN b.listing_ids; END IF;
 IF b.status<>'review' THEN RAISE EXCEPTION 'Import cannot be confirmed'; END IF;
 IF EXISTS (
  SELECT 1 FROM jsonb_array_elements(b.rows) e
  JOIN public.listings l ON l.owner_id=uid AND l.country=e->'listing'->>'country'
   AND lower(btrim(regexp_replace(l.title,'[[:space:]]+',' ','g')))=lower(btrim(regexp_replace(e->'listing'->>'title','[[:space:]]+',' ','g')))
   AND lower(btrim(regexp_replace(coalesce(l.location_city,''),'[[:space:]]+',' ','g')))=lower(btrim(regexp_replace(coalesce(e->'listing'->>'location_city',''),'[[:space:]]+',' ','g')))
  WHERE jsonb_array_length(e->'errors')=0
 ) OR EXISTS (
  SELECT 1 FROM jsonb_array_elements(b.rows) e WHERE jsonb_array_length(e->'errors')=0
  GROUP BY e->'listing'->>'country',lower(btrim(regexp_replace(e->'listing'->>'title','[[:space:]]+',' ','g'))),lower(btrim(regexp_replace(coalesce(e->'listing'->>'location_city',''),'[[:space:]]+',' ','g'))) HAVING count(*)>1
 ) THEN RAISE EXCEPTION 'Duplicate listing detected; upload again for a fresh review'; END IF;
 SELECT count(*) INTO required FROM jsonb_array_elements(b.rows) WHERE jsonb_array_length(e->'errors')=0;
 IF required=0 THEN RAISE EXCEPTION 'No valid rows to import'; END IF;
 FOR r IN SELECT value->'listing' FROM jsonb_array_elements(b.rows) WHERE jsonb_array_length(value->'errors')=0 LOOP
  lid:=gen_random_uuid();
  INSERT INTO public.listings(id,owner_id,title,slug,summary,description,industry,country,location_city,location_state,price_cents,price_label,status,boosted,is_confidential,expires_at,standard_credit_consumed_at)
  VALUES(lid,uid,r->>'title','import-'||lid::text,r->>'summary',r->>'description',r->>'industry',r->>'country',r->>'location_city',r->>'location_state',(r->>'price_cents')::bigint,r->>'price_label','draft',false,coalesce((r->>'is_confidential')::boolean,false),NULL,NULL);
  ids:=array_append(ids,lid);
 END LOOP;
 UPDATE public.listing_import_batches SET status='committed',listing_ids=ids,committed_at=now() WHERE id=b.id;
 RETURN ids;
END $function$;
REVOKE ALL ON FUNCTION public.confirm_listing_import(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_listing_import(uuid) TO authenticated, service_role;CREATE OR REPLACE FUNCTION public.apply_verified_checkout(p_event_id text,p_session_id text,p_user_id uuid,p_plan_code text,p_kind text,p_standard integer,p_boosted integer,p_amount integer,p_currency text,p_subscription_id text DEFAULT NULL,p_customer_id text DEFAULT NULL,p_period_end timestamptz DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inserted_id uuid; slots integer; seats integer; total integer;
BEGIN
 IF p_plan_code IN ('broker_solo_monthly','broker_growth_monthly','broker_scale_monthly','private_listing_180d') THEN
  slots:=CASE p_plan_code WHEN 'broker_solo_monthly' THEN 5 WHEN 'broker_growth_monthly' THEN 15 WHEN 'broker_scale_monthly' THEN 40 ELSE 1 END;
  seats:=CASE p_plan_code WHEN 'broker_growth_monthly' THEN 3 WHEN 'broker_scale_monthly' THEN 10 ELSE 1 END;
  total:=CASE p_plan_code WHEN 'broker_solo_monthly' THEN 10890 WHEN 'broker_growth_monthly' THEN 21890 WHEN 'broker_scale_monthly' THEN 43890 ELSE 24900 END;
  IF p_currency<>'AUD' OR p_amount<>total OR p_standard<>slots OR p_boosted<>0 OR p_kind<>(CASE WHEN p_plan_code='private_listing_180d' THEN 'single' ELSE 'sub' END) THEN RAISE EXCEPTION 'Invalid catalogue payment'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('commerce:'||p_user_id::text,0));
  INSERT INTO public.payment_events(event_id,session_id,user_id,currency,amount_minor) VALUES(p_event_id,p_session_id,p_user_id,p_currency,p_amount) ON CONFLICT(event_id) DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.purchases(user_id,stripe_session_id,type,plan_code,amount_cents,status,currency) VALUES(p_user_id,p_session_id,CASE WHEN p_kind='sub' THEN 'subscription'::public.purchase_type ELSE 'ad_pack'::public.purchase_type END,p_plan_code,p_amount,'paid',p_currency) ON CONFLICT(stripe_session_id) DO NOTHING RETURNING id INTO inserted_id;
  IF inserted_id IS NULL THEN RETURN false; END IF;
  IF p_kind='sub' THEN
   IF p_subscription_id IS NULL OR p_period_end IS NULL THEN RAISE EXCEPTION 'Subscription identifier and period required'; END IF;
   IF EXISTS(SELECT 1 FROM public.subscriptions WHERE user_id=p_user_id AND stripe_subscription_id<>p_subscription_id AND status IN ('active','canceled','cancelled','past_due') AND current_period_end>now()) THEN RAISE EXCEPTION 'A subscription already exists; use an explicit plan change'; END IF;
   INSERT INTO public.subscriptions(user_id,stripe_subscription_id,stripe_customer_id,plan_code,status,standard_quota,boosted_quota,seat_limit,entitlement_model,current_period_end)
   VALUES(p_user_id,p_subscription_id,p_customer_id,p_plan_code,'active',slots,0,seats,'slots',p_period_end)
   ON CONFLICT(user_id) WHERE entitlement_model='slots' DO UPDATE SET stripe_subscription_id=excluded.stripe_subscription_id,stripe_customer_id=excluded.stripe_customer_id,plan_code=excluded.plan_code,status='active',standard_quota=excluded.standard_quota,seat_limit=excluded.seat_limit,current_period_end=excluded.current_period_end,updated_at=now();
  ELSE
   INSERT INTO public.ad_credits(user_id,private_remaining) VALUES(p_user_id,1) ON CONFLICT(user_id) DO UPDATE SET private_remaining=ad_credits.private_remaining+1,updated_at=now();
  END IF;
  RETURN true;
 END IF;
 IF p_standard<0 OR p_boosted<0 OR p_amount<0 OR p_kind NOT IN ('sub','pack','single') THEN RAISE EXCEPTION 'Invalid verified payment'; END IF;
 INSERT INTO public.payment_events(event_id,session_id,user_id,currency,amount_minor) VALUES(p_event_id,p_session_id,p_user_id,p_currency,p_amount) ON CONFLICT(event_id) DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.purchases(user_id,stripe_session_id,type,plan_code,amount_cents,status,currency) VALUES(p_user_id,p_session_id,CASE WHEN p_kind='sub' THEN 'subscription'::public.purchase_type ELSE 'ad_pack'::public.purchase_type END,p_plan_code,p_amount,'paid',p_currency) ON CONFLICT(stripe_session_id) DO NOTHING RETURNING id INTO inserted_id;
 IF inserted_id IS NULL THEN RETURN false; END IF;
 IF p_kind='sub' THEN
 IF p_subscription_id IS NULL OR p_period_end IS NULL THEN RAISE EXCEPTION 'Subscription identifier and period required'; END IF;
 INSERT INTO public.subscriptions(user_id,stripe_subscription_id,stripe_customer_id,plan_code,status,standard_quota,boosted_quota,current_period_end) VALUES(p_user_id,p_subscription_id,p_customer_id,p_plan_code,'active',p_standard,p_boosted,p_period_end) ON CONFLICT(stripe_subscription_id) DO UPDATE SET status='active',standard_quota=p_standard,boosted_quota=p_boosted,current_period_end=p_period_end,updated_at=now();
 END IF;
 INSERT INTO public.ad_credits(user_id,standard_remaining,boosted_remaining) VALUES(p_user_id,p_standard,p_boosted) ON CONFLICT(user_id) DO UPDATE SET standard_remaining=ad_credits.standard_remaining+excluded.standard_remaining,boosted_remaining=ad_credits.boosted_remaining+excluded.boosted_remaining,updated_at=now();
 RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.apply_verified_checkout(text,text,uuid,text,text,integer,integer,integer,text,text,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_verified_checkout(text,text,uuid,text,text,integer,integer,integer,text,text,text,timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.apply_subscription_snapshot(p_event_id text,p_created bigint,p_subscription_id text,p_plan_code text,p_status text,p_period_end timestamptz,p_cancel boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.subscriptions%rowtype; slots integer; seats integer;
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
 IF p_status IN ('active','canceled','cancelled') AND p_period_end>now() THEN
 UPDATE public.listings SET expires_at=p_period_end WHERE entitlement_model='slots' AND (owner_id=s.user_id OR owner_id IN (SELECT m.user_id FROM public.organisation_members m JOIN public.organisations o ON o.id=m.organisation_id WHERE o.owner_id=s.user_id));
 ELSE
 UPDATE public.listings SET expires_at=least(coalesce(expires_at,now()),now()) WHERE entitlement_model='slots' AND (owner_id=s.user_id OR owner_id IN (SELECT m.user_id FROM public.organisation_members m JOIN public.organisations o ON o.id=m.organisation_id WHERE o.owner_id=s.user_id));
 END IF;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.apply_subscription_snapshot(text,bigint,text,text,text,timestamptz,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_subscription_snapshot(text,bigint,text,text,text,timestamptz,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.apply_listing_refund(p_event_id text,p_payment_intent text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.purchases%rowtype;
BEGIN
 SELECT * INTO p FROM public.purchases WHERE payment_intent_id=p_payment_intent FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.payment_events(event_id,session_id,user_id,currency,amount_minor) VALUES(p_event_id,'refund:'||p_payment_intent,p.user_id,coalesce(p.currency,'AUD'),-p.amount_cents) ON CONFLICT(event_id) DO NOTHING;
 IF NOT FOUND OR p.status='refunded' THEN RETURN false; END IF;
 UPDATE public.purchases SET status='refunded' WHERE id=p.id;
 IF p.plan_code='private_listing_180d' THEN
 IF p.fulfilled_listing_id IS NULL THEN UPDATE public.ad_credits SET private_remaining=greatest(0,private_remaining-1) WHERE user_id=p.user_id;
 ELSE UPDATE public.listings SET status='expired',expires_at=now() WHERE id=p.fulfilled_listing_id AND owner_id=p.user_id; END IF;
 END IF;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.apply_listing_refund(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_listing_refund(text,text) TO service_role;
