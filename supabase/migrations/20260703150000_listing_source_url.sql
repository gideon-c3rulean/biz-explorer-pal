-- Track where an imported listing came from (external platform URL).
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS source_url TEXT;
