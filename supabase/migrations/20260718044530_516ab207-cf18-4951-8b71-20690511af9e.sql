ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'AU';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'AU';
CREATE INDEX IF NOT EXISTS listings_country_idx ON public.listings(country);