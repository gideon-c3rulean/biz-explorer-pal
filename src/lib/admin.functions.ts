import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
export const getAdminWorkspace = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {data:allowed,error:roleError}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});
 if(roleError || !allowed) throw new Error('Administrator access is required.');
 const {supabaseAdmin:s}=await import('@/integrations/supabase/client.server');
 const [leads,tickets,paid,subscriptions,revenue,verifications]=await Promise.all([
  s.from('acquisition_leads').select('id,user_id,brokerage_name,country,status,active_listings,last_interaction,created_at').order('created_at',{ascending:false}).limit(100),
   s.from('support_tickets').select('id,user_id,subject,context,status,created_at').order('created_at',{ascending:false}).limit(100),
  s.from('purchases').select('id',{count:'exact',head:true}).eq('status','paid'),
  s.from('subscriptions').select('id',{count:'exact',head:true}).eq('status','active'),
  context.supabase.rpc('get_admin_revenue'),
  s.from('brokerage_verifications').select('id,user_id,firm_name,linkedin_company_url,linkedin_profile_url,website_url,status,review_notes,reviewed_at,created_at').order('created_at',{ascending:false}).limit(100),
 ]);
 if([leads,tickets,paid,subscriptions,revenue,verifications].some(r=>r.error)) throw new Error('The administration workspace could not be loaded.');
 return {revenue:revenue.data??[],leads:leads.data??[],tickets:tickets.data??[],verifications:verifications.data??[],paidPurchases:paid.count??0,activeSubscriptions:subscriptions.count??0};
});
export const updateSupportStatus = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(input=>z.object({id:z.string().uuid(),status:z.enum(['open','in_review','resolved'])}).parse(input)).handler(async({data,context})=>{
 const {data:allowed,error}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});
 if(error || !allowed) throw new Error('Administrator access is required.');
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {error:updateError}=await supabaseAdmin.from('support_tickets').update({status:data.status}).eq('id',data.id);
 if(updateError) throw new Error('The support status could not be updated.');
 const {error:auditError}=await supabaseAdmin.from('audit_logs').insert({user_id:context.userId,action:'support_status_updated',entity_id:data.id,details:{status:data.status}});
 if(auditError) throw new Error('Status changed, but its audit record failed.');
 return {ok:true};
});
