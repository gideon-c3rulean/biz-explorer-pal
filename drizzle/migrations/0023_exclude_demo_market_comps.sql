-- Market medians must not treat seeded demonstration listings as comparable sales.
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
    WHERE status IN ('active', 'sold')
      AND price_cents IS NOT NULL
      AND price_cents > 0
      AND coalesce(description, '') NOT ILIKE '%This is a demonstration listing created to showcase%'
    GROUP BY industry
  ) t;
$$;
