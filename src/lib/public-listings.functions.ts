import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { publicListingsSchema, listingPageRange, isDemonstrationListing } from './public-listings';

export const getPublicListings = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => publicListingsSchema.parse(input))
  .handler(async ({ data }) => {
    const url = process.env['SUPABASE_URL'];
    const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    if (!url || !key) throw new Error('Public listings are temporarily unavailable.');
    const client = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
        headers.set('apikey', key);
        return fetch(input, { ...init, headers });
      } },
    });
    let query = client.from('listings')
      .select('id,slug,title,summary,description,image_url,price_label,price_cents,revenue_cents,ebitda_cents,industry,location_city,location_state,country,is_franchise,is_confidential,boosted', { count: 'exact' })
      .eq('status', 'active').eq('is_confidential', false);
    const term = data.q?.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim();
    if (term) query = query.or(`title.ilike.%${term}%,summary.ilike.%${term}%,description.ilike.%${term}%`);
    if (data.country) query = query.eq('country', data.country);
    if (data.industry) query = query.eq('industry', data.industry);
    if (data.state) query = query.eq('location_state', data.state);
    if (data.franchise) query = query.eq('is_franchise', true);
    if (data.price_min != null) query = query.gte('price_cents', data.price_min);
    if (data.price_max != null) query = query.lte('price_cents', data.price_max);
    if (data.sort === 'price_asc' || data.sort === 'price_desc') query = query.order('price_cents', { ascending: data.sort === 'price_asc', nullsFirst: false });
    else query = query.order('boosted', { ascending: false }).order('created_at', { ascending: false });
    const { from, to } = listingPageRange(data.page);
    const { data: rows, count, error } = await query.order('id').range(from, to);
    if (error) { console.error('Public listing read failed', error.code); throw new Error('Could not load listings. Please try again.'); }
    const items = (rows ?? []).map(({ description, ...listing }) => ({ ...listing, is_demo: isDemonstrationListing(description) }));
    return { items, total: count ?? 0, page: data.page };
  });
