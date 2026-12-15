-- Per-user counters for public listing URL imports. No listing content is stored.
-- Idempotent: safe to apply again if the table or function already exists.
CREATE TABLE IF NOT EXISTS public.listing_url_import_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS listing_url_import_attempts_user_created_idx
  ON public.listing_url_import_attempts (user_id, created_at DESC);

ALTER TABLE public.listing_url_import_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.listing_url_import_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.listing_url_import_attempts TO service_role;

CREATE OR REPLACE FUNCTION public.consume_listing_url_import()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  recent integer;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('url-import:' || uid::text, 0));
  DELETE FROM public.listing_url_import_attempts
  WHERE user_id = uid AND created_at < now() - interval '1 day';
  SELECT count(*) INTO recent
  FROM public.listing_url_import_attempts
  WHERE user_id = uid AND created_at > now() - interval '1 hour';
  IF recent >= 20 THEN
    RAISE EXCEPTION 'You have reached the listing URL import limit. Try again in an hour.';
  END IF;
  INSERT INTO public.listing_url_import_attempts (user_id) VALUES (uid);
END;
$$;

REVOKE ALL ON FUNCTION public.consume_listing_url_import() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_listing_url_import() TO authenticated, service_role;
