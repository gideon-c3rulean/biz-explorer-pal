CREATE TABLE public.explee_onboarding_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  customer_type text CHECK (customer_type IN ('broker', 'private_seller')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'revoked')),
  source text NOT NULL DEFAULT 'explee',
  country text NOT NULL DEFAULT 'AU',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  revoked_at timestamptz
);
REVOKE ALL ON public.explee_onboarding_sessions FROM public, anon, authenticated;
GRANT ALL ON public.explee_onboarding_sessions TO service_role;
ALTER TABLE public.explee_onboarding_sessions ENABLE ROW LEVEL SECURITY;
CREATE INDEX explee_onboarding_sessions_user_id_idx ON public.explee_onboarding_sessions (user_id);
CREATE INDEX explee_onboarding_sessions_expires_at_idx ON public.explee_onboarding_sessions (expires_at);
CREATE TRIGGER explee_onboarding_sessions_touch_updated_at BEFORE UPDATE ON public.explee_onboarding_sessions FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.explee_funnel_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.explee_onboarding_sessions(id) ON DELETE CASCADE,
  user_id uuid,
  event_name text NOT NULL CHECK (event_name IN (
    'explee_page_view',
    'customer_type_selected',
    'business_identification_started',
    'business_identification_completed',
    'broker_workspace_previewed',
    'broker_portfolio_imported',
    'private_listing_generated',
    'private_listing_previewed',
    'pricing_viewed',
    'checkout_started',
    'account_created',
    'payment_succeeded',
    'payment_failed',
    'subscription_activated',
    'listing_approved',
    'listing_published',
    'onboarding_completed'
  )),
  customer_type text CHECK (customer_type IN ('broker', 'private_seller')),
  country text,
  source text NOT NULL DEFAULT 'explee',
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.explee_funnel_events FROM public, anon, authenticated;
GRANT ALL ON public.explee_funnel_events TO service_role;
ALTER TABLE public.explee_funnel_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX explee_funnel_events_session_id_created_at_idx ON public.explee_funnel_events (session_id, created_at DESC);
CREATE INDEX explee_funnel_events_event_name_created_at_idx ON public.explee_funnel_events (event_name, created_at DESC);
CREATE INDEX explee_funnel_events_user_id_idx ON public.explee_funnel_events (user_id);
COMMENT ON TABLE public.explee_onboarding_sessions IS 'Private server-owned Explee onboarding sessions. Only hashes of opaque browser tokens are stored.';
COMMENT ON TABLE public.explee_funnel_events IS 'Private server-owned commerce funnel events; not a visitor analytics or page-view store.';