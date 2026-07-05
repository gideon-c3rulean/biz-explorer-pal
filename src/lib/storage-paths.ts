import { supabase } from "@/integrations/supabase/client";

/**
 * Extracts the object path from a Supabase storage URL (signed or public) for
 * the given bucket. Returns null for anything else — e.g. external image URLs
 * on listings imported from other platforms — so callers can safely map over
 * mixed URL lists.
 */
export function storagePathFromUrl(url: string, bucket: string): string | null {
  const m = url.match(new RegExp(`/storage/v1/object/(?:sign|public)/${bucket}/([^?]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Best-effort deletion of storage objects referenced by URL. Never throws. */
export async function removeStorageUrls(urls: string[], bucket = "listing-images"): Promise<void> {
  const paths = urls
    .map((u) => storagePathFromUrl(u, bucket))
    .filter((p): p is string => !!p);
  if (paths.length === 0) return;
  try {
    await supabase.storage.from(bucket).remove(paths);
  } catch {
    // Orphaned files are preferable to a failed user action.
  }
}
