CREATE INDEX IF NOT EXISTS data_room_documents_listing_id_idx ON public.data_room_documents (listing_id);
CREATE INDEX IF NOT EXISTS data_room_views_document_id_idx ON public.data_room_views (document_id);

DROP POLICY IF EXISTS funnel_events_admin_select ON public.funnel_events;
CREATE POLICY funnel_events_admin_select ON public.funnel_events
  FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));