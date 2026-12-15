-- Public count of Deal Packs generated for real listings.
-- One Deal Pack is one listing with a generated valuation summary (financials), teaser or information memorandum.
-- The function returns a single integer. Demonstration listings are excluded. No listing or event row is exposed.
-- deal_pack_generation_events stays closed to anon and authenticated. Safe to run more than once.

CREATE OR REPLACE FUNCTION public.generated_deal_pack_count()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(DISTINCT e.listing_id)::integer
  FROM public.deal_pack_generation_events e
  INNER JOIN public.listings l ON l.id = e.listing_id
  WHERE e.kind IN ('financials', 'teaser', 'im')
    AND coalesce(l.description, '') NOT ILIKE '%This is a demonstration listing created to showcase%';
$$;

REVOKE ALL ON FUNCTION public.generated_deal_pack_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generated_deal_pack_count() TO anon, authenticated, service_role;

REVOKE ALL ON TABLE public.deal_pack_generation_events FROM PUBLIC, anon, authenticated;
