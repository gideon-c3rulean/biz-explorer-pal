
-- Add images column
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS images text[] NOT NULL DEFAULT '{}';

-- Replace RPC to support images array + unlimited credits for @utopiacapfin.com
CREATE OR REPLACE FUNCTION public.create_listing_with_credit(
  p_title text, p_slug text, p_summary text, p_description text, p_industry text,
  p_price_label text, p_price_cents bigint, p_location_city text, p_location_state text,
  p_image_url text, p_is_franchise boolean, p_boosted boolean, p_images text[] DEFAULT '{}'
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_unlimited boolean := false;
  v_std int; v_bst int; v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid;
  IF v_email LIKE '%@utopiacapfin.com' THEN v_unlimited := true; END IF;

  IF NOT v_unlimited THEN
    SELECT standard_remaining, boosted_remaining INTO v_std, v_bst
      FROM public.ad_credits WHERE user_id = v_uid FOR UPDATE;
    IF v_std IS NULL THEN RAISE EXCEPTION 'No credits available'; END IF;
    IF v_std < 1 THEN RAISE EXCEPTION 'Insufficient standard credits'; END IF;
    IF p_boosted AND v_bst < 1 THEN RAISE EXCEPTION 'Insufficient boosted credits'; END IF;
  END IF;

  INSERT INTO public.listings (
    owner_id, title, slug, summary, description, industry,
    price_label, price_cents, location_city, location_state,
    image_url, images, is_franchise, boosted, status, expires_at
  ) VALUES (
    v_uid, p_title, p_slug, p_summary, p_description, p_industry,
    p_price_label, p_price_cents, p_location_city, p_location_state,
    p_image_url, COALESCE(p_images, '{}'), p_is_franchise, p_boosted, 'active',
    now() + interval '90 days'
  ) RETURNING id INTO v_id;

  IF NOT v_unlimited THEN
    UPDATE public.ad_credits
      SET standard_remaining = standard_remaining - 1,
          boosted_remaining  = boosted_remaining - CASE WHEN p_boosted THEN 1 ELSE 0 END,
          updated_at = now()
    WHERE user_id = v_uid;
  END IF;

  RETURN v_id;
END; $$;

-- Storage policies for listing-images bucket
CREATE POLICY "Listing images are readable by anyone"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'listing-images');

CREATE POLICY "Users can upload their own listing images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'listing-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can update their own listing images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'listing-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete their own listing images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'listing-images' AND auth.uid()::text = (storage.foldername(name))[1]);
