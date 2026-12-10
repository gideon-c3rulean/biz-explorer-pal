import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { sheetInputSchema, validateListingSheet } from './listing-sheet';

export const getListingImports = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {data,error}=await context.supabase.from('listing_import_batches').select('*').eq('user_id',context.userId).order('created_at',{ascending:false}).limit(20);
 if(error) throw new Error('Your imports could not be loaded.');
 return data??[];
});
export const stageListingImport = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(input=>sheetInputSchema.parse(input)).handler(async({data,context})=>{
 const rows=validateListingSheet(data.rows);
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {data:batch,error}=await supabaseAdmin.from('listing_import_batches').insert({user_id:context.userId,file_name:data.file_name,rows}).select('*').single();
 if(error) throw new Error('The import could not be saved.');
 return batch;
});
export const confirmListingImport = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(input=>z.object({id:z.string().uuid()}).parse(input)).handler(async({data,context})=>{
 const {data:ids,error}=await context.supabase.rpc('confirm_listing_import',{p_batch_id:data.id});
 if(error) throw new Error(error.message.includes('Insufficient') ? 'You need one existing listing credit per valid row before confirming.' : 'This import could not be confirmed. Refresh and try again.');
 return {ids};
});
