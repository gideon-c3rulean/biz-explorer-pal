-- First-touch campaign parameters on funnel_events.
-- The application stores utm_source, utm_medium and utm_campaign from the
-- visitor's first visit and copies those values onto later conversion rows.
-- Each value is trimmed, capped at 100 characters and limited to a safe
-- charset. A full referring link, a query string or an email is dropped
-- rather than stored. This migration does not add a public read and does
-- not change row level security. Safe to run more than once.

DO $$
BEGIN
  IF to_regclass('public.funnel_events') IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.funnel_events
  SET
    utm_source = CASE
      WHEN utm_source IS NULL THEN NULL
      WHEN btrim(utm_source) ~ '^[A-Za-z0-9][A-Za-z0-9._-]*$' THEN left(btrim(utm_source), 100)
      ELSE NULL
    END,
    utm_medium = CASE
      WHEN utm_medium IS NULL THEN NULL
      WHEN btrim(utm_medium) ~ '^[A-Za-z0-9][A-Za-z0-9._-]*$' THEN left(btrim(utm_medium), 100)
      ELSE NULL
    END,
    utm_campaign = CASE
      WHEN utm_campaign IS NULL THEN NULL
      WHEN btrim(utm_campaign) ~ '^[A-Za-z0-9][A-Za-z0-9._-]*$' THEN left(btrim(utm_campaign), 100)
      ELSE NULL
    END
  WHERE utm_source IS NOT NULL
     OR utm_medium IS NOT NULL
     OR utm_campaign IS NOT NULL;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'funnel_events_utm_safe'
      AND conrelid = 'public.funnel_events'::regclass
  ) THEN
    ALTER TABLE public.funnel_events
      ADD CONSTRAINT funnel_events_utm_safe
      CHECK (
        (utm_source IS NULL OR utm_source ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$')
        AND (utm_medium IS NULL OR utm_medium ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$')
        AND (utm_campaign IS NULL OR utm_campaign ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$')
      );
    COMMENT ON CONSTRAINT funnel_events_utm_safe ON public.funnel_events IS
      'First-touch campaign parameters: at most 100 characters, letters, digits, ".", "_" and "-" only.';
  END IF;
END $$;
