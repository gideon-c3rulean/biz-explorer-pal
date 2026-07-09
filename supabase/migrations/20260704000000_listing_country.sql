-- Multi-country support: tag listings and profiles with an ISO country code.
-- Currency, regions and formatting are derived from the code in src/lib/geo.ts,
-- so no currency column is stored. Existing rows default to AU.

ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'AU';
CREATE INDEX IF NOT EXISTS listings_country_idx ON public.listings(country);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'AU';

-- Buyer demand and market comps stay country-agnostic for now; when per-country
-- analytics are needed they can filter on listings.country.
