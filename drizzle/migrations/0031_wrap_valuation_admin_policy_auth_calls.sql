DROP POLICY IF EXISTS valuation_leads_admin_read ON public.valuation_leads;
CREATE POLICY valuation_leads_admin_read
  ON public.valuation_leads
  FOR SELECT
  TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

DROP POLICY IF EXISTS valuation_results_admin_read ON public.valuation_results;
CREATE POLICY valuation_results_admin_read
  ON public.valuation_results
  FOR SELECT
  TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));