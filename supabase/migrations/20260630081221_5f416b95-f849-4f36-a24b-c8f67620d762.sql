
-- Create a listing and consume credits atomically
CREATE OR REPLACE FUNCTION public.create_listing_with_credit(
  p_title text,
  p_slug text,
  p_summary text,
  p_description text,
  p_industry text,
  p_price_label text,
  p_price_cents bigint,
  p_location_city text,
  p_location_state text,
  p_image_url text,
  p_is_franchise boolean,
  p_boosted boolean
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_std int;
  v_bst int;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT standard_remaining, boosted_remaining INTO v_std, v_bst
  FROM public.ad_credits WHERE user_id = v_uid FOR UPDATE;

  IF v_std IS NULL THEN
    RAISE EXCEPTION 'No credits available';
  END IF;
  IF v_std < 1 THEN
    RAISE EXCEPTION 'Insufficient standard credits';
  END IF;
  IF p_boosted AND v_bst < 1 THEN
    RAISE EXCEPTION 'Insufficient boosted credits';
  END IF;

  INSERT INTO public.listings (
    owner_id, title, slug, summary, description, industry,
    price_label, price_cents, location_city, location_state,
    image_url, is_franchise, boosted, status, expires_at
  ) VALUES (
    v_uid, p_title, p_slug, p_summary, p_description, p_industry,
    p_price_label, p_price_cents, p_location_city, p_location_state,
    p_image_url, p_is_franchise, p_boosted, 'active',
    now() + interval '90 days'
  ) RETURNING id INTO v_id;

  UPDATE public.ad_credits
    SET standard_remaining = standard_remaining - 1,
        boosted_remaining  = boosted_remaining - CASE WHEN p_boosted THEN 1 ELSE 0 END,
        updated_at = now()
  WHERE user_id = v_uid;

  RETURN v_id;
END; $$;

GRANT EXECUTE ON FUNCTION public.create_listing_with_credit(text,text,text,text,text,text,bigint,text,text,text,boolean,boolean) TO authenticated;

-- Public view counter
CREATE OR REPLACE FUNCTION public.increment_listing_views(p_slug text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.listings SET views = COALESCE(views,0) + 1
  WHERE slug = p_slug AND status = 'active';
$$;

GRANT EXECUTE ON FUNCTION public.increment_listing_views(text) TO anon, authenticated;
