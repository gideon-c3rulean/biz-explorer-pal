-- saved_searches
CREATE TABLE public.saved_searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  q TEXT,
  industry TEXT,
  state TEXT,
  franchise BOOLEAN,
  price_min BIGINT,
  price_max BIGINT,
  email_alerts BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX saved_searches_user_idx ON public.saved_searches(user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_searches TO authenticated;
GRANT ALL ON public.saved_searches TO service_role;
ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner manage saved searches" ON public.saved_searches
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- broker intelligence
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS vendor_report_token UUID NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS listings_vendor_report_token_idx
  ON public.listings(vendor_report_token);

CREATE OR REPLACE FUNCTION public.get_vendor_report(p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_listing public.listings%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_counts jsonb;
BEGIN
  SELECT * INTO v_listing FROM public.listings WHERE vendor_report_token = p_token;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_listing.owner_id;
  SELECT jsonb_object_agg(s.status, s.cnt) INTO v_counts
  FROM (
    SELECT e.status::text AS status, count(*) AS cnt
    FROM public.enquiries e
    WHERE e.listing_id = v_listing.id
    GROUP BY e.status
  ) s;
  RETURN jsonb_build_object(
    'title', v_listing.title,
    'slug', CASE WHEN v_listing.status = 'active' THEN v_listing.slug ELSE NULL END,
    'status', v_listing.status::text,
    'industry', v_listing.industry,
    'location_city', v_listing.location_city,
    'location_state', v_listing.location_state,
    'image_url', v_listing.image_url,
    'price_label', v_listing.price_label,
    'price_cents', v_listing.price_cents,
    'boosted', v_listing.boosted,
    'views', v_listing.views,
    'created_at', v_listing.created_at,
    'enquiry_counts', COALESCE(v_counts, '{}'::jsonb),
    'broker_name', COALESCE(v_profile.company_name, v_profile.full_name),
    'broker_logo', v_profile.logo_url,
    'broker_phone', v_profile.phone,
    'broker_is_broker', (v_profile.account_type = 'broker')
  );
END; $$;
REVOKE EXECUTE ON FUNCTION public.get_vendor_report(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_vendor_report(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_buyer_demand(p_industry text DEFAULT NULL, p_state text DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'matching', (
      SELECT count(*) FROM public.saved_searches ss
      WHERE (p_industry IS NULL OR ss.industry IS NULL OR ss.industry = p_industry)
        AND (p_state IS NULL OR ss.state IS NULL OR ss.state = p_state)
    ),
    'total', (SELECT count(*) FROM public.saved_searches),
    'by_industry', COALESCE((
      SELECT jsonb_object_agg(t.industry, t.cnt)
      FROM (
        SELECT industry, count(*) AS cnt
        FROM public.saved_searches
        WHERE industry IS NOT NULL
        GROUP BY industry
        ORDER BY cnt DESC
        LIMIT 8
      ) t
    ), '{}'::jsonb)
  );
$$;
REVOKE EXECUTE ON FUNCTION public.get_buyer_demand(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_buyer_demand(text, text) TO anon, authenticated;

-- listings extras
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS source_url TEXT;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS is_confidential BOOLEAN NOT NULL DEFAULT false;

DO $$ BEGIN
  CREATE TYPE public.nda_status AS ENUM ('pending','approved','declined');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE public.nda_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT,
  status public.nda_status NOT NULL DEFAULT 'pending',
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  funds_doc_path TEXT,
  UNIQUE (listing_id, buyer_id)
);
CREATE INDEX nda_requests_listing_idx ON public.nda_requests(listing_id, status);
GRANT SELECT, INSERT, UPDATE ON public.nda_requests TO authenticated;
GRANT ALL ON public.nda_requests TO service_role;
ALTER TABLE public.nda_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "buyer requests access" ON public.nda_requests FOR INSERT TO authenticated
  WITH CHECK (
    buyer_id = auth.uid()
    AND length(name) BETWEEN 1 AND 200
    AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = listing_id AND l.status = 'active' AND l.is_confidential
    )
  );
CREATE POLICY "buyer reads own requests" ON public.nda_requests FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());
CREATE POLICY "owner reads listing requests" ON public.nda_requests FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid()));
CREATE POLICY "owner decides requests" ON public.nda_requests FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid()));

CREATE TABLE public.listing_confidential (
  listing_id UUID PRIMARY KEY REFERENCES public.listings(id) ON DELETE CASCADE,
  business_name TEXT,
  details TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.listing_confidential TO authenticated;
GRANT ALL ON public.listing_confidential TO service_role;
ALTER TABLE public.listing_confidential ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner manages confidential payload" ON public.listing_confidential FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid()));
CREATE POLICY "approved buyer reads confidential payload" ON public.listing_confidential FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.nda_requests r
    WHERE r.listing_id = listing_confidential.listing_id
      AND r.buyer_id = auth.uid()
      AND r.status = 'approved'
  ));
CREATE TRIGGER tg_listing_confidential_updated BEFORE UPDATE ON public.listing_confidential
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- nda-docs storage policies
CREATE POLICY "nda docs buyer upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'nda-docs' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "nda docs buyer read own"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'nda-docs' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "nda docs listing owner read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'nda-docs'
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id::text = (storage.foldername(name))[2] AND l.owner_id = auth.uid()
    )
  );

-- notifications
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'listing_match',
  listing_id UUID REFERENCES public.listings(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  href TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, listing_id, type)
);
CREATE INDEX notifications_user_unread_idx ON public.notifications(user_id, read);
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner reads notifications" ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "owner updates notifications" ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "owner deletes notifications" ON public.notifications FOR DELETE TO authenticated
  USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.notify_matching_buyers()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.notifications (user_id, type, listing_id, title, body)
    SELECT
      ss.user_id,
      'listing_match',
      NEW.id,
      'New match: ' || NEW.title,
      'Matches your saved search "' || ss.name || '"'
    FROM public.saved_searches ss
    WHERE ss.user_id <> NEW.owner_id
      AND (ss.industry IS NULL OR ss.industry = NEW.industry)
      AND (ss.state IS NULL OR ss.state = NEW.location_state)
      AND (ss.franchise IS NULL OR ss.franchise = NEW.is_franchise)
      AND (ss.price_min IS NULL OR (NEW.price_cents IS NOT NULL AND NEW.price_cents >= ss.price_min))
      AND (ss.price_max IS NULL OR (NEW.price_cents IS NOT NULL AND NEW.price_cents <= ss.price_max))
      AND (
        ss.q IS NULL
        OR NEW.title ILIKE '%' || ss.q || '%'
        OR COALESCE(NEW.summary, '') ILIKE '%' || ss.q || '%'
        OR COALESCE(NEW.description, '') ILIKE '%' || ss.q || '%'
      )
    ON CONFLICT (user_id, listing_id, type) DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.notify_matching_buyers() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER tg_notify_matching_buyers
  AFTER INSERT OR UPDATE OF status ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.notify_matching_buyers();

CREATE OR REPLACE FUNCTION public.get_market_comps()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(jsonb_object_agg(t.industry, t.stats), '{}'::jsonb)
  FROM (
    SELECT
      industry,
      jsonb_build_object(
        'count', count(*),
        'median_price_cents', percentile_cont(0.5) WITHIN GROUP (ORDER BY price_cents),
        'median_multiple', (
          percentile_cont(0.5) WITHIN GROUP (ORDER BY price_cents::numeric / NULLIF(ebitda_cents, 0))
            FILTER (WHERE ebitda_cents > 0)
        )
      ) AS stats
    FROM public.listings
    WHERE status IN ('active', 'sold') AND price_cents IS NOT NULL AND price_cents > 0
    GROUP BY industry
  ) t;
$$;
REVOKE EXECUTE ON FUNCTION public.get_market_comps() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_market_comps() TO anon, authenticated;

-- deal rooms
CREATE POLICY "buyer reads own enquiries" ON public.enquiries FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

CREATE TABLE public.deal_docs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id UUID NOT NULL REFERENCES public.enquiries(id) ON DELETE CASCADE,
  uploader_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  label TEXT NOT NULL,
  viewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX deal_docs_enquiry_idx ON public.deal_docs(enquiry_id);
GRANT SELECT, INSERT, DELETE ON public.deal_docs TO authenticated;
GRANT ALL ON public.deal_docs TO service_role;
ALTER TABLE public.deal_docs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "parties read deal docs" ON public.deal_docs FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.enquiries e
      LEFT JOIN public.listings l ON l.id = e.listing_id
      WHERE e.id = deal_docs.enquiry_id
        AND (e.buyer_id = auth.uid() OR l.owner_id = auth.uid())
    )
  );
CREATE POLICY "parties add deal docs" ON public.deal_docs FOR INSERT TO authenticated
  WITH CHECK (
    uploader_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.enquiries e
      LEFT JOIN public.listings l ON l.id = e.listing_id
      WHERE e.id = deal_docs.enquiry_id
        AND (e.buyer_id = auth.uid() OR l.owner_id = auth.uid())
    )
  );
CREATE POLICY "uploader removes own doc" ON public.deal_docs FOR DELETE TO authenticated
  USING (uploader_id = auth.uid());

CREATE OR REPLACE FUNCTION public.mark_deal_doc_viewed(p_doc uuid)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  UPDATE public.deal_docs d
  SET viewed_at = COALESCE(d.viewed_at, now())
  WHERE d.id = p_doc
    AND d.uploader_id <> auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.enquiries e
      LEFT JOIN public.listings l ON l.id = e.listing_id
      WHERE e.id = d.enquiry_id
        AND (e.buyer_id = auth.uid() OR l.owner_id = auth.uid())
    );
$$;
REVOKE EXECUTE ON FUNCTION public.mark_deal_doc_viewed(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_deal_doc_viewed(uuid) TO authenticated;

CREATE POLICY "deal docs parties upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'deal-docs'
    AND EXISTS (
      SELECT 1 FROM public.enquiries e
      LEFT JOIN public.listings l ON l.id = e.listing_id
      WHERE e.id::text = (storage.foldername(name))[1]
        AND (e.buyer_id = auth.uid() OR l.owner_id = auth.uid())
    )
  );
CREATE POLICY "deal docs parties read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'deal-docs'
    AND EXISTS (
      SELECT 1 FROM public.enquiries e
      LEFT JOIN public.listings l ON l.id = e.listing_id
      WHERE e.id::text = (storage.foldername(name))[1]
        AND (e.buyer_id = auth.uid() OR l.owner_id = auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.notify_deal_doc()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_buyer uuid;
  v_owner uuid;
  v_listing uuid;
  v_title text;
  v_target uuid;
BEGIN
  SELECT e.buyer_id, l.owner_id, l.id, l.title
    INTO v_buyer, v_owner, v_listing, v_title
  FROM public.enquiries e
  LEFT JOIN public.listings l ON l.id = e.listing_id
  WHERE e.id = NEW.enquiry_id;

  v_target := CASE WHEN NEW.uploader_id = v_owner THEN v_buyer ELSE v_owner END;
  IF v_target IS NOT NULL AND v_target <> NEW.uploader_id THEN
    INSERT INTO public.notifications (user_id, type, listing_id, title, body, href)
    VALUES (
      v_target, 'deal_doc', v_listing,
      'New document shared: ' || COALESCE(v_title, 'your deal'),
      NEW.label,
      '/deals/' || NEW.enquiry_id
    )
    ON CONFLICT (user_id, listing_id, type)
    DO UPDATE SET read = false, created_at = now(), body = EXCLUDED.body, href = EXCLUDED.href, title = EXCLUDED.title;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.notify_deal_doc() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER tg_notify_deal_doc
  AFTER INSERT ON public.deal_docs
  FOR EACH ROW EXECUTE FUNCTION public.notify_deal_doc();

NOTIFY pgrst, 'reload schema';