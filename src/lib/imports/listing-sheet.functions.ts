import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { mapListingRows, sheetInputSchema, validateListingSheet, type ExistingListingIdentity } from './listing-sheet';

export const getListingImports = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {data,error}=await context.supabase.from('listing_import_batches').select('*').eq('user_id',context.userId).order('created_at',{ascending:false}).limit(20);
 if(error) throw new Error('Your imports could not be loaded.');
 return data??[];
});
export const stageListingImport = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(input=>sheetInputSchema.parse(input)).handler(async({data,context})=>{
 const mapped=data.field_mapping ? mapListingRows(data.rows,data.field_mapping) : data.rows;
 const preliminary=validateListingSheet(mapped);
 const countries=[...new Set(preliminary.filter(row=>row.errors.length===0).map(row=>row.listing.country))];
 const existing:ExistingListingIdentity[]=[];
 if(countries.length) {
  for(let offset=0; ; offset+=1000) {
   const {data:page,error:readError}=await context.supabase.from('listings').select('title,country,location_city').eq('owner_id',context.userId).in('country',countries).order('id').range(offset,offset+999);
   if(readError) throw new Error('Existing listings could not be checked. No import was saved.');
   existing.push(...(page??[]));
   if((page?.length??0)<1000) break;
   if(offset>=99000) throw new Error('Your inventory is too large for this import. Please contact support.');
  }
 }
 const rows=validateListingSheet(mapped,existing);
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {data:batch,error}=await supabaseAdmin.from('listing_import_batches').insert({user_id:context.userId,file_name:data.file_name,rows}).select('*').single();
 if(error) throw new Error('The import could not be saved.');
 return batch;
});
export const confirmListingImport = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(input=>z.object({id:z.string().uuid()}).parse(input)).handler(async({data,context})=>{
 const {data:ids,error}=await context.supabase.rpc('confirm_listing_import',{p_batch_id:data.id});
 if(error) throw new Error(error.message.includes('Duplicate listing') ? 'One of these listings now exists in your account. Upload the spreadsheet again for a fresh review; no credits were used.' : 'This import could not be confirmed. Refresh and try again.');
 const created=Array.isArray(ids)?ids.length:0;
 if(created>0) {
  const { recordFirstListing } = await import('@/lib/analytics.server');
  await recordFirstListing(context.userId, created, 'import');
  await import('../owner-alerts.server')
    .then((mod) => mod.notifyFirstListingForUser(context.userId, created))
    .catch((alertError: unknown) => {
      console.error('Owner first-listing alert failed.', { name: alertError instanceof Error ? alertError.name : 'Error' });
    });
 }
 return {ids};
});
