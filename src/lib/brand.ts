/**
 * White-label firm branding — the identity applied to a firm's deliverables
 * and their public microsite. When a firm has branding, Utopia.Broker never
 * appears on anything a buyer sees.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Brand = {
  user_id: string;
  slug: string;
  firm_name: string;
  tagline: string | null;
  logo_url: string | null;
  primary_color: string;
  accent_color: string | null;
  contact_email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  about: string | null;
  disclaimer: string | null;
  published: boolean;
};

export const BRAND_FIELDS =
  "user_id, slug, firm_name, tagline, logo_url, primary_color, accent_color, contact_email, phone, website, address, about, disclaimer, published";

export function brandSlug(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "firm"
  );
}

/** #48bbed -> [72,187,237]. Falls back to the platform blue. */
export function hexToRgb(hex: string | null | undefined): [number, number, number] {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec((hex ?? "").trim());
  if (!m || !m[1]) return [72, 187, 237];
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function hexClean(hex: string | null | undefined) {
  const [r, g, b] = hexToRgb(hex);
  return [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Readable text colour on top of a brand colour. */
export function contrastOn(hex: string | null | undefined) {
  const [r, g, b] = hexToRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#181a1c" : "#ffffff";
}

/** Load the signed-in user's firm branding (null when they haven't set one up). */
export function useBrand() {
  const [brand, setBrand] = useState<Brand | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setBrand(null);
      setLoading(false);
      return;
    }
    const { data } = await supabase.from("firm_branding").select(BRAND_FIELDS).eq("user_id", auth.user.id).maybeSingle();
    setBrand((data as Brand) ?? null);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { brand, loading, reload: load, setBrand };
}
