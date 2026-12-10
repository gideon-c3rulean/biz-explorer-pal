CREATE INDEX IF NOT EXISTS listings_import_identity_idx ON public.listings (owner_id, country, lower(btrim(regexp_replace(title, '[[:space:]]+', ' ', 'g'))), lower(btrim(regexp_replace(coalesce(location_city, ''), '[[:space:]]+', ' ', 'g'))));
CREATE OR REPLACE FUNCTION public.confirm_listing_import(p_batch_id uuid)
RETURNS uuid[] LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
 SELECT count(*) INTO required FROM jsonb_array_elements(b.rows) e WHERE jsonb_array_length(e->'errors')=0;
 IF required=0 THEN RAISE EXCEPTION 'No valid rows to import'; END IF;
 SELECT lower(email) LIKE '%@utopiacapfin.com' INTO unlimited FROM auth.users WHERE id=uid;
 IF NOT coalesce(unlimited,false) THEN
 SELECT standard_remaining INTO available FROM public.ad_credits WHERE user_id=uid FOR UPDATE;
 IF coalesce(available,0)<required THEN RAISE EXCEPTION 'Insufficient listing credits for this import'; END IF;
 UPDATE public.ad_credits SET standard_remaining=standard_remaining-required,updated_at=now() WHERE user_id=uid;
 END IF;
 FOR r IN SELECT value->'listing' FROM jsonb_array_elements(b.rows) WHERE jsonb_array_length(value->'errors')=0 LOOP
 lid:=gen_random_uuid();
 INSERT INTO public.listings(id,owner_id,title,slug,summary,description,industry,country,location_city,location_state,price_cents,price_label,status,boosted,is_confidential,expires_at) VALUES(lid,uid,r->>'title','import-'||lid::text,r->>'summary',r->>'description',r->>'industry',r->>'country',r->>'location_city',r->>'location_state',(r->>'price_cents')::bigint,r->>'price_label','draft',false,coalesce((r->>'is_confidential')::boolean,false),now()+interval '90 days');
 ids:=array_append(ids,lid);
 END LOOP;
 UPDATE public.listing_import_batches SET status='committed',listing_ids=ids,committed_at=now() WHERE id=b.id;
 RETURN ids;
END $function$;
REVOKE ALL ON FUNCTION public.confirm_listing_import(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_listing_import(uuid) TO authenticated, service_role;