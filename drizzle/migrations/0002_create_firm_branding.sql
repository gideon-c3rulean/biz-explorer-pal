CREATE TABLE IF NOT EXISTS public.firm_branding (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  firm_name text NOT NULL,
  tagline text,
  logo_url text,
  primary_color text NOT NULL DEFAULT '#48bbed',
  accent_color text,
  contact_email text,
  phone text,
  website text,
  address text,
  about text,
  disclaimer text,
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.firm_branding TO authenticated;
GRANT SELECT ON public.firm_branding TO anon;
GRANT ALL ON public.firm_branding TO service_role;

ALTER TABLE public.firm_branding ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their branding"
  ON public.firm_branding FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Published branding is public"
  ON public.firm_branding FOR SELECT TO anon, authenticated
  USING (published = true);

CREATE TRIGGER firm_branding_touch
  BEFORE UPDATE ON public.firm_branding
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS firm_branding_slug_idx ON public.firm_branding (slug);