import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { parseListingHtml, type ImportedMeta } from "./listing-import-parse";

export { parseListingHtml };
export type { ImportedMeta };

const urlSchema = z.object({
  url: z.string().trim().url().max(2000),
});

async function consumeUrlImport(supabase: {
  rpc: (fn: "consume_listing_url_import") => PromiseLike<{ error: { message: string } | null }>;
}) {
  const { error } = await supabase.rpc("consume_listing_url_import");
  if (!error) return;
  if (/limit/i.test(error.message)) {
    throw new Error("You have reached the listing URL import limit. Try again in an hour.");
  }
  throw new Error("Listing URL import is not available right now.");
}

/** Read public listing metadata. Authenticated and rate limited so it cannot be used as an open proxy. */
export const fetchListingMeta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => urlSchema.parse(input))
  .handler(async ({ data, context }): Promise<ImportedMeta> => {
    await consumeUrlImport(context.supabase);
    const { fetchPublicHtml } = await import("./listing-url-fetch");
    const page = await fetchPublicHtml(data.url);
    const meta = parseListingHtml(page.html, page.finalUrl);
    if (!meta.title) throw new Error("Couldn't find a listing title on that page.");
    return meta;
  });
