CREATE TYPE public.app_role AS ENUM ('admin','user');
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,role public.app_role NOT NULL,UNIQUE(user_id,role));
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id=(select auth.uid()));
CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated,service_role;
CREATE TABLE public.listing_import_batches (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,file_name text NOT NULL,rows jsonb NOT NULL,status text NOT NULL DEFAULT 'review',listing_ids uuid[] NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),committed_at timestamptz);
GRANT SELECT ON public.listing_import_batches TO authenticated;
GRANT ALL ON public.listing_import_batches TO service_role;
ALTER TABLE public.listing_import_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own import batches" ON public.listing_import_batches FOR SELECT TO authenticated USING (user_id=(select auth.uid()));
CREATE INDEX listing_import_batches_user_created_idx ON public.listing_import_batches(user_id,created_at DESC);
CREATE FUNCTION public.confirm_listing_import(p_batch_id uuid) RETURNS uuid[] LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.listing_import_batches%ROWTYPE; uid uuid := auth.uid(); unlimited boolean; required integer; available integer; r jsonb; lid uuid; ids uuid[] := '{}';
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
 SELECT * INTO b FROM public.listing_import_batches WHERE id=p_batch_id AND user_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Import not found'; END IF;
 IF b.status='committed' THEN RETURN b.listing_ids; END IF;
 IF b.status<>'review' THEN RAISE EXCEPTION 'Import cannot be confirmed'; END IF;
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
END $$;
REVOKE EXECUTE ON FUNCTION public.confirm_listing_import(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.confirm_listing_import(uuid) TO authenticated;
