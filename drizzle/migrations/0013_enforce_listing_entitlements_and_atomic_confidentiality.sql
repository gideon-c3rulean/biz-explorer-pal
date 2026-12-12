ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS standard_credit_consumed_at timestamptz;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS boost_credit_consumed_at timestamptz;
UPDATE public.listings SET standard_credit_consumed_at = created_at WHERE standard_credit_consumed_at IS NULL;
UPDATE public.listings SET boost_credit_consumed_at = created_at WHERE boosted AND boost_credit_consumed_at IS NULL;
COMMENT ON COLUMN public.listings.standard_credit_consumed_at IS 'Set when standard listing capacity is consumed; retained while paused so reactivation is not double-charged.';
COMMENT ON COLUMN public.listings.boost_credit_consumed_at IS 'Set when boosted capacity is consumed; retained when unboosted so reactivation is not double-charged.';

DROP POLICY IF EXISTS "owner insert listing" ON public.listings;
REVOKE INSERT, UPDATE ON public.listings FROM authenticated;
GRANT UPDATE (
  title, slug, summary, description, industry, price_cents, price_label,
  location_city, location_state, location_postcode, image_url, images,
  is_franchise, revenue_cents, ebitda_cents, employees, established_year,
  source_url, country
) ON public.listings TO authenticated;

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
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF length(btrim(p_title)) < 2 OR length(p_title) > 180 OR length(btrim(p_slug)) < 2 THEN
    RAISE EXCEPTION 'A valid listing title and URL are required';
  END IF;
  IF p_country NOT IN ('AU','NZ','US','GB','CA','IE','SG','ZA','ID') THEN
    RAISE EXCEPTION 'Unsupported listing country';
  END IF;
  SELECT lower(email) LIKE '%@utopiacapfin.com' INTO v_unlimited FROM auth.users WHERE id = v_uid;
  IF NOT coalesce(v_unlimited, false) THEN
    SELECT standard_remaining, boosted_remaining INTO v_std, v_bst
      FROM public.ad_credits WHERE user_id = v_uid FOR UPDATE;
    IF v_std IS NULL OR v_std < 1 THEN RAISE EXCEPTION 'Insufficient standard credits'; END IF;
    IF p_boosted AND coalesce(v_bst, 0) < 1 THEN RAISE EXCEPTION 'Insufficient boosted credits'; END IF;
  END IF;
  INSERT INTO public.listings (
    owner_id, title, slug, summary, description, industry,
    price_label, price_cents, location_city, location_state,
    image_url, images, is_franchise, boosted, status, expires_at,
    country, is_confidential, revenue_cents, ebitda_cents, employees, established_year,
    standard_credit_consumed_at, boost_credit_consumed_at
  ) VALUES (
    v_uid, p_title, p_slug, p_summary, p_description, p_industry,
    p_price_label, p_price_cents, p_location_city, p_location_state,
    p_image_url, coalesce(p_images, '{}'), p_is_franchise, p_boosted, 'active',
    now() + interval '90 days', p_country, coalesce(p_is_confidential, false),
    p_revenue_cents, p_ebitda_cents, p_employees, p_established_year,
    now(), CASE WHEN p_boosted THEN now() ELSE NULL END
  ) RETURNING id INTO v_id;
  IF coalesce(p_is_confidential, false) THEN
    INSERT INTO public.listing_confidential(listing_id, business_name, details)
      VALUES(v_id, nullif(btrim(p_confidential_business_name), ''), nullif(btrim(p_confidential_details), ''));
  END IF;
  IF NOT coalesce(v_unlimited, false) THEN
    UPDATE public.ad_credits
      SET standard_remaining = standard_remaining - 1,
          boosted_remaining = boosted_remaining - CASE WHEN p_boosted THEN 1 ELSE 0 END,
          updated_at = now()
      WHERE user_id = v_uid;
  END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_listing_with_credit(text,text,text,text,text,text,bigint,text,text,text,boolean,boolean,text[],text,boolean,text,text,bigint,bigint,integer,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_listing_with_credit(text,text,text,text,text,text,bigint,text,text,text,boolean,boolean,text[],text,boolean,text,text,bigint,bigint,integer,integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_listing_with_credit(
  p_title text, p_slug text, p_summary text, p_description text, p_industry text,
  p_price_label text, p_price_cents bigint, p_location_city text, p_location_state text,
  p_image_url text, p_is_franchise boolean, p_boosted boolean, p_images text[] DEFAULT '{}'::text[]
) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.create_listing_with_credit(
    p_title, p_slug, p_summary, p_description, p_industry, p_price_label,
    p_price_cents, p_location_city, p_location_state, p_image_url,
    p_is_franchise, p_boosted, p_images, 'AU', false, NULL, NULL, NULL, NULL, NULL, NULL
  );
$$;
REVOKE ALL ON FUNCTION public.create_listing_with_credit(text,text,text,text,text,text,bigint,text,text,text,boolean,boolean,text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_listing_with_credit(text,text,text,text,text,text,bigint,text,text,text,boolean,boolean,text[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_listing_publication(p_listing_id uuid, p_publish boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  l public.listings%ROWTYPE;
  v_unlimited boolean := false;
  v_std integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO l FROM public.listings WHERE id = p_listing_id AND owner_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Listing not found'; END IF;
  IF p_publish AND l.status <> 'active' THEN
    IF length(btrim(l.title)) < 2 OR length(btrim(l.industry)) < 2 OR length(btrim(coalesce(l.description, ''))) < 20 THEN
      RAISE EXCEPTION 'Complete the title, industry and description before publishing';
    END IF;
    IF l.standard_credit_consumed_at IS NULL OR coalesce(l.expires_at, now() - interval '1 second') < now() THEN
      SELECT lower(email) LIKE '%@utopiacapfin.com' INTO v_unlimited FROM auth.users WHERE id = v_uid;
      IF NOT coalesce(v_unlimited, false) THEN
        SELECT standard_remaining INTO v_std FROM public.ad_credits WHERE user_id = v_uid FOR UPDATE;
        IF coalesce(v_std, 0) < 1 THEN RAISE EXCEPTION 'Insufficient standard credits'; END IF;
        UPDATE public.ad_credits SET standard_remaining = standard_remaining - 1, updated_at = now() WHERE user_id = v_uid;
      END IF;
      UPDATE public.listings SET standard_credit_consumed_at = now(), expires_at = now() + interval '90 days' WHERE id = l.id;
    END IF;
  END IF;
  UPDATE public.listings SET status = CASE WHEN p_publish THEN 'active'::public.listing_status ELSE 'draft'::public.listing_status END, updated_at = now()
    WHERE id = l.id;
  RETURN l.id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_listing_publication(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_listing_publication(uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_listing_boost(p_listing_id uuid, p_boosted boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  l public.listings%ROWTYPE;
  v_unlimited boolean := false;
  v_bst integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO l FROM public.listings WHERE id = p_listing_id AND owner_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Listing not found'; END IF;
  IF p_boosted AND NOT l.boosted AND l.boost_credit_consumed_at IS NULL THEN
    SELECT lower(email) LIKE '%@utopiacapfin.com' INTO v_unlimited FROM auth.users WHERE id = v_uid;
    IF NOT coalesce(v_unlimited, false) THEN
      SELECT boosted_remaining INTO v_bst FROM public.ad_credits WHERE user_id = v_uid FOR UPDATE;
      IF coalesce(v_bst, 0) < 1 THEN RAISE EXCEPTION 'Insufficient boosted credits'; END IF;
      UPDATE public.ad_credits SET boosted_remaining = boosted_remaining - 1, updated_at = now() WHERE user_id = v_uid;
    END IF;
    UPDATE public.listings SET boost_credit_consumed_at = now() WHERE id = l.id;
  END IF;
  UPDATE public.listings SET boosted = p_boosted, updated_at = now() WHERE id = l.id;
  RETURN l.id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_listing_boost(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_listing_boost(uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_listing_confidentiality(
  p_listing_id uuid, p_is_confidential boolean, p_business_name text, p_details text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.listings WHERE id = p_listing_id AND owner_id = v_uid) THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;
  UPDATE public.listings SET is_confidential = p_is_confidential, updated_at = now() WHERE id = p_listing_id AND owner_id = v_uid;
  IF p_is_confidential THEN
    INSERT INTO public.listing_confidential(listing_id, business_name, details)
      VALUES(p_listing_id, nullif(btrim(p_business_name), ''), nullif(btrim(p_details), ''))
    ON CONFLICT(listing_id) DO UPDATE SET business_name = excluded.business_name, details = excluded.details, updated_at = now();
  END IF;
  RETURN p_listing_id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_listing_confidentiality(uuid, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_listing_confidentiality(uuid, boolean, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.notify_matching_buyers()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'active' AND NOT NEW.is_confidential AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.notifications (user_id, type, listing_id, title, body)
    SELECT ss.user_id, 'listing_match', NEW.id, 'New match: ' || NEW.title, 'Matches your saved search "' || ss.name || '"'
    FROM public.saved_searches ss
    WHERE ss.user_id <> NEW.owner_id
      AND (ss.industry IS NULL OR ss.industry = NEW.industry)
      AND (ss.state IS NULL OR ss.state = NEW.location_state)
      AND (ss.franchise IS NULL OR ss.franchise = NEW.is_franchise)
      AND (ss.price_min IS NULL OR (NEW.price_cents IS NOT NULL AND NEW.price_cents >= ss.price_min))
      AND (ss.price_max IS NULL OR (NEW.price_cents IS NOT NULL AND NEW.price_cents <= ss.price_max))
      AND (ss.q IS NULL OR NEW.title ILIKE '%' || ss.q || '%' OR coalesce(NEW.summary, '') ILIKE '%' || ss.q || '%' OR coalesce(NEW.description, '') ILIKE '%' || ss.q || '%')
    ON CONFLICT (user_id, listing_id, type) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_matching_buyers() FROM PUBLIC, anon, authenticated;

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
 SELECT lower(email) LIKE '%@utopiacapfin.com' INTO unlimited FROM auth.users WHERE id=uid;
 IF NOT coalesce(unlimited,false) THEN
  SELECT standard_remaining INTO available FROM public.ad_credits WHERE user_id=uid FOR UPDATE;
  IF coalesce(available,0)<required THEN RAISE EXCEPTION 'Insufficient listing credits for this import'; END IF;
  UPDATE public.ad_credits SET standard_remaining=standard_remaining-required,updated_at=now() WHERE user_id=uid;
 END IF;
 FOR r IN SELECT value->'listing' FROM jsonb_array_elements(b.rows) WHERE jsonb_array_length(value->'errors')=0 LOOP
  lid:=gen_random_uuid();
  INSERT INTO public.listings(id,owner_id,title,slug,summary,description,industry,country,location_city,location_state,price_cents,price_label,status,boosted,is_confidential,expires_at,standard_credit_consumed_at)
  VALUES(lid,uid,r->>'title','import-'||lid::text,r->>'summary',r->>'description',r->>'industry',r->>'country',r->>'location_city',r->>'location_state',(r->>'price_cents')::bigint,r->>'price_label','draft',false,coalesce((r->>'is_confidential')::boolean,false),now()+interval '90 days',now());
  ids:=array_append(ids,lid);
 END LOOP;
 UPDATE public.listing_import_batches SET status='committed',listing_ids=ids,committed_at=now() WHERE id=b.id;
 RETURN ids;
END $function$;
REVOKE ALL ON FUNCTION public.confirm_listing_import(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_listing_import(uuid) TO authenticated, service_role;