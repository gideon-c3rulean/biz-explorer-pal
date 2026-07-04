-- Roadmap pack: proof-of-funds uploads on NDA requests, in-app buyer match
-- notifications, and live market comps for the valuation calculator.

-- ————— 1) Proof of funds —————
-- Private bucket; path convention: {buyer_id}/{listing_id}/{filename}
INSERT INTO storage.buckets (id, name, public)
VALUES ('nda-docs', 'nda-docs', false)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.nda_requests ADD COLUMN IF NOT EXISTS funds_doc_path TEXT;

CREATE POLICY "nda docs buyer upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'nda-docs' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "nda docs buyer read own"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'nda-docs' AND auth.uid()::text = (storage.foldername(name))[1]);

-- The listing owner may read funds statements uploaded for their listing.
CREATE POLICY "nda docs listing owner read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'nda-docs'
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id::text = (storage.foldername(name))[2] AND l.owner_id = auth.uid()
    )
  );

-- ————— 2) In-app match notifications —————
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'listing_match',
  listing_id UUID REFERENCES public.listings(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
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
-- No INSERT policy: rows are only created by the trigger below (security definer).

-- Fan out to matching saved searches whenever a listing becomes active.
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
      'Matches your saved search “' || ss.name || '”'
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

-- ————— 3) Live market comps —————
-- Aggregate medians only; safe for anonymous use on the valuation page.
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
