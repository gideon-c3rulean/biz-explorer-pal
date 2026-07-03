-- Broker intelligence layer: shareable vendor reports + aggregate buyer demand.

-- 1) Secret shareable token per listing for live vendor campaign reports.
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS vendor_report_token UUID NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS listings_vendor_report_token_idx
  ON public.listings(vendor_report_token);

-- 2) Public vendor report: anyone holding the secret token (the vendor) can read
--    aggregate campaign stats for that one listing. No PII from enquiries leaks —
--    only counts by status.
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

-- 3) Aggregate buyer demand from saved searches. Aggregates only — never rows,
--    never who. A NULL industry/state on a saved search means "watching all",
--    so it legitimately counts toward any segment's demand.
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
