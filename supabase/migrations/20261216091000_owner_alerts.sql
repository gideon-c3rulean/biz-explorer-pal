-- Owner alert dedupe and hourly cap. Drizzle revision 0034.
-- Revisions 0032 and 0033 are reserved by parallel work. 0029 to 0031 are already on main.
-- Rows store an event type and an entity key only. No email address, name,
-- listing title or payment secret is stored.
-- Idempotent. RLS is on and there is no policy, so anon and authenticated
-- cannot read or write. Server handlers use the service role, which bypasses RLS.

CREATE TABLE IF NOT EXISTS public.owner_alerts_sent (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type IN (
    'signup',
    'first_listing',
    'deal_pack',
    'checkout_started',
    'signup_cap',
    'first_listing_cap',
    'deal_pack_cap',
    'checkout_started_cap'
  )),
  entity_key text NOT NULL CHECK (
    char_length(entity_key) BETWEEN 1 AND 160
    AND entity_key ~ '^[A-Za-z0-9_.:-]+$'
    AND position('@' IN entity_key) = 0
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS owner_alerts_sent_event_entity_idx
  ON public.owner_alerts_sent (event_type, entity_key);

CREATE INDEX IF NOT EXISTS owner_alerts_sent_type_created_idx
  ON public.owner_alerts_sent (event_type, created_at DESC);

ALTER TABLE public.owner_alerts_sent ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.owner_alerts_sent FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.owner_alerts_sent TO service_role;

COMMENT ON TABLE public.owner_alerts_sent IS
  'Dedupe and hourly cap for owner alert emails. No contact details are stored. No policies: anon and authenticated have no privileges.';
