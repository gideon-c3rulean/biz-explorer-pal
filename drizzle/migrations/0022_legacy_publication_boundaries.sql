CREATE OR REPLACE FUNCTION public.set_listing_boost(p_listing_id uuid, p_boosted boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  l public.listings%ROWTYPE;
  v_unlimited boolean := false;
  v_bst integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO l FROM public.listings WHERE id = p_listing_id AND owner_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Listing not found'; END IF;
  IF p_boosted AND l.entitlement_model<>'legacy_credits' THEN RAISE EXCEPTION 'Featured placement is not available for this product'; END IF;
  IF p_boosted AND NOT l.boosted AND l.boost_credit_consumed_at IS NULL THEN
    SELECT legacy_unlimited INTO v_unlimited FROM public.ad_credits WHERE user_id=v_uid;
    IF NOT coalesce(v_unlimited, false) THEN
      SELECT boosted_remaining INTO v_bst FROM public.ad_credits WHERE user_id = v_uid FOR UPDATE;
      IF coalesce(v_bst, 0) < 1 THEN RAISE EXCEPTION 'Insufficient boosted credits'; END IF;
      UPDATE public.ad_credits SET boosted_remaining = boosted_remaining - 1, updated_at = now() WHERE user_id = v_uid;
    END IF;
    UPDATE public.listings SET boost_credit_consumed_at = now() WHERE id = l.id;
  END IF;
  UPDATE public.listings SET boosted = p_boosted, updated_at = now() WHERE id = l.id;
  RETURN l.id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_listing_boost(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_listing_boost(uuid, boolean) TO authenticated, service_role;


CREATE OR REPLACE FUNCTION public.create_listing_with_credit(p_title text,p_slug text,p_summary text,p_description text,p_industry text,p_price_label text,p_price_cents bigint,p_location_city text,p_location_state text,p_image_url text,p_is_franchise boolean,p_boosted boolean)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 SELECT public.create_listing_with_credit(p_title,p_slug,p_summary,p_description,p_industry,p_price_label,p_price_cents,p_location_city,p_location_state,p_image_url,p_is_franchise,p_boosted,'{}'::text[],'AU',false,NULL,NULL,NULL,NULL,NULL,NULL);
$$;
REVOKE ALL ON FUNCTION public.create_listing_with_credit(text,text,text,text,text,text,bigint,text,text,text,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_listing_with_credit(text,text,text,text,text,text,bigint,text,text,text,boolean,boolean) TO authenticated,service_role;
