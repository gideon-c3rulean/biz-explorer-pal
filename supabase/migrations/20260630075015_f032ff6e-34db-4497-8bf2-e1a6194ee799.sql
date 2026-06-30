
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;

DROP POLICY "anyone send enquiry" ON public.enquiries;
CREATE POLICY "anyone send enquiry" ON public.enquiries FOR INSERT
  WITH CHECK (
    length(name) BETWEEN 1 AND 200
    AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    AND length(message) BETWEEN 1 AND 5000
    AND EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.status = 'active')
  );
