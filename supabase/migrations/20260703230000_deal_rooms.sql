-- Deal rooms: per-enquiry two-way document sharing between the listing owner
-- (broker) and a signed-in enquirer, with viewed receipts. Access is enforced
-- through the enquiry↔listing relationship at the RLS layer.

INSERT INTO storage.buckets (id, name, public)
VALUES ('deal-docs', 'deal-docs', false)
ON CONFLICT (id) DO NOTHING;

-- Buyers could never read the enquiries they sent; deal rooms need that.
CREATE POLICY "buyer reads own enquiries" ON public.enquiries FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

CREATE TABLE public.deal_docs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id UUID NOT NULL REFERENCES public.enquiries(id) ON DELETE CASCADE,
  uploader_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  label TEXT NOT NULL,
  viewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX deal_docs_enquiry_idx ON public.deal_docs(enquiry_id);
GRANT SELECT, INSERT, DELETE ON public.deal_docs TO authenticated;
GRANT ALL ON public.deal_docs TO service_role;
ALTER TABLE public.deal_docs ENABLE ROW LEVEL SECURITY;

-- "Party" = the enquiry's buyer, or the owner of the enquiry's listing.
CREATE POLICY "parties read deal docs" ON public.deal_docs FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.enquiries e
      LEFT JOIN public.listings l ON l.id = e.listing_id
      WHERE e.id = deal_docs.enquiry_id
        AND (e.buyer_id = auth.uid() OR l.owner_id = auth.uid())
    )
  );
CREATE POLICY "parties add deal docs" ON public.deal_docs FOR INSERT TO authenticated
  WITH CHECK (
    uploader_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.enquiries e
      LEFT JOIN public.listings l ON l.id = e.listing_id
      WHERE e.id = deal_docs.enquiry_id
        AND (e.buyer_id = auth.uid() OR l.owner_id = auth.uid())
    )
  );
CREATE POLICY "uploader removes own doc" ON public.deal_docs FOR DELETE TO authenticated
  USING (uploader_id = auth.uid());

-- Viewed receipt: only the counterparty (not the uploader) can mark a doc viewed.
CREATE OR REPLACE FUNCTION public.mark_deal_doc_viewed(p_doc uuid)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  UPDATE public.deal_docs d
  SET viewed_at = COALESCE(d.viewed_at, now())
  WHERE d.id = p_doc
    AND d.uploader_id <> auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.enquiries e
      LEFT JOIN public.listings l ON l.id = e.listing_id
      WHERE e.id = d.enquiry_id
        AND (e.buyer_id = auth.uid() OR l.owner_id = auth.uid())
    );
$$;
REVOKE EXECUTE ON FUNCTION public.mark_deal_doc_viewed(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_deal_doc_viewed(uuid) TO authenticated;

-- Storage policies; path convention: {enquiry_id}/{filename}
CREATE POLICY "deal docs parties upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'deal-docs'
    AND EXISTS (
      SELECT 1 FROM public.enquiries e
      LEFT JOIN public.listings l ON l.id = e.listing_id
      WHERE e.id::text = (storage.foldername(name))[1]
        AND (e.buyer_id = auth.uid() OR l.owner_id = auth.uid())
    )
  );
CREATE POLICY "deal docs parties read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'deal-docs'
    AND EXISTS (
      SELECT 1 FROM public.enquiries e
      LEFT JOIN public.listings l ON l.id = e.listing_id
      WHERE e.id::text = (storage.foldername(name))[1]
        AND (e.buyer_id = auth.uid() OR l.owner_id = auth.uid())
    )
  );

-- Optional deep link on notifications + fan-out when a doc is shared.
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS href TEXT;

CREATE OR REPLACE FUNCTION public.notify_deal_doc()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_buyer uuid;
  v_owner uuid;
  v_listing uuid;
  v_title text;
  v_target uuid;
BEGIN
  SELECT e.buyer_id, l.owner_id, l.id, l.title
    INTO v_buyer, v_owner, v_listing, v_title
  FROM public.enquiries e
  LEFT JOIN public.listings l ON l.id = e.listing_id
  WHERE e.id = NEW.enquiry_id;

  v_target := CASE WHEN NEW.uploader_id = v_owner THEN v_buyer ELSE v_owner END;
  IF v_target IS NOT NULL AND v_target <> NEW.uploader_id THEN
    INSERT INTO public.notifications (user_id, type, listing_id, title, body, href)
    VALUES (
      v_target, 'deal_doc', v_listing,
      'New document shared: ' || COALESCE(v_title, 'your deal'),
      NEW.label,
      '/deals/' || NEW.enquiry_id
    )
    ON CONFLICT (user_id, listing_id, type)
    DO UPDATE SET read = false, created_at = now(), body = EXCLUDED.body, href = EXCLUDED.href, title = EXCLUDED.title;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.notify_deal_doc() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER tg_notify_deal_doc
  AFTER INSERT ON public.deal_docs
  FOR EACH ROW EXECUTE FUNCTION public.notify_deal_doc();
