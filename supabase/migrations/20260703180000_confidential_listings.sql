-- Confidential (NDA-gated) listings: the public row is a blind profile; the
-- sensitive payload lives in listing_confidential and is only readable by the
-- owner and by buyers whose NDA request has been approved. Enforced with RLS,
-- not UI logic.

ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS is_confidential BOOLEAN NOT NULL DEFAULT false;

DO $$ BEGIN
  CREATE TYPE public.nda_status AS ENUM ('pending','approved','declined');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Buyer requests: one per buyer per listing. signed_at records acceptance of
-- the confidentiality undertaking.
CREATE TABLE public.nda_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT,
  status public.nda_status NOT NULL DEFAULT 'pending',
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  UNIQUE (listing_id, buyer_id)
);
CREATE INDEX nda_requests_listing_idx ON public.nda_requests(listing_id, status);
GRANT SELECT, INSERT, UPDATE ON public.nda_requests TO authenticated;
GRANT ALL ON public.nda_requests TO service_role;
ALTER TABLE public.nda_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "buyer requests access" ON public.nda_requests FOR INSERT TO authenticated
  WITH CHECK (
    buyer_id = auth.uid()
    AND length(name) BETWEEN 1 AND 200
    AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = listing_id AND l.status = 'active' AND l.is_confidential
    )
  );
CREATE POLICY "buyer reads own requests" ON public.nda_requests FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());
CREATE POLICY "owner reads listing requests" ON public.nda_requests FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid()));
CREATE POLICY "owner decides requests" ON public.nda_requests FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid()));

-- The gated payload itself.
CREATE TABLE public.listing_confidential (
  listing_id UUID PRIMARY KEY REFERENCES public.listings(id) ON DELETE CASCADE,
  business_name TEXT,
  details TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.listing_confidential TO authenticated;
GRANT ALL ON public.listing_confidential TO service_role;
ALTER TABLE public.listing_confidential ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner manages confidential payload" ON public.listing_confidential FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.owner_id = auth.uid()));
CREATE POLICY "approved buyer reads confidential payload" ON public.listing_confidential FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.nda_requests r
    WHERE r.listing_id = listing_confidential.listing_id
      AND r.buyer_id = auth.uid()
      AND r.status = 'approved'
  ));
CREATE TRIGGER tg_listing_confidential_updated BEFORE UPDATE ON public.listing_confidential
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
