
DO $$ BEGIN
  CREATE TYPE public.enquiry_status AS ENUM ('new','read','replied','archived');
EXCEPTION WHEN duplicate_object THEN null; END $$;

ALTER TABLE public.enquiries
  ADD COLUMN IF NOT EXISTS status public.enquiry_status NOT NULL DEFAULT 'new';

CREATE INDEX IF NOT EXISTS enquiries_listing_status_idx ON public.enquiries(listing_id, status);

DROP POLICY IF EXISTS "Owners update enquiries on their listings" ON public.enquiries;
CREATE POLICY "Owners update enquiries on their listings"
ON public.enquiries FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = enquiries.listing_id AND l.owner_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.listings l WHERE l.id = enquiries.listing_id AND l.owner_id = auth.uid()));
