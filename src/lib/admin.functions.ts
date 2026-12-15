import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { summarizeExpleeFunnels } from './explee-reporting';
import { summarizeBrokerGrowth } from './admin-growth';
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
 async function readAll<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from <= 20000; from += 1000) {
   const result = await read(from, from + 999);
   if (result.error) throw new Error('Broker reporting could not be loaded.');
   const page = result.data ?? [];
   if (rows.length + page.length > 20000) throw new Error('Broker reporting exceeds the current reporting limit. No partial totals are shown.');
   rows.push(...page);
   if (page.length < 1000) return rows;
  }
  throw new Error('Broker reporting could not be completed.');
 }
 const [brokerProfiles,branding,listingRecords,purchaseRecords,subscriptionRecords,leadRecords]=await Promise.all([
  readAll((from,to)=>s.from('profiles').select('user_id,country,company_name').eq('account_type','broker').order('id').range(from,to)),
  readAll((from,to)=>s.from('firm_branding').select('user_id,published').order('user_id').range(from,to)),
  readAll((from,to)=>s.from('listings').select('owner_id,status,description').eq('status','active').order('id').range(from,to)),
  readAll((from,to)=>s.from('purchases').select('user_id,currency,amount_cents,status').eq('status','paid').order('id').range(from,to)),
  readAll((from,to)=>s.from('subscriptions').select('user_id,plan_code,status').order('id').range(from,to)),
  readAll((from,to)=>s.from('acquisition_leads').select('user_id,source,utm_source,created_at').order('id').range(from,to)),
 ]);
 const [funnelSessions,funnelEvents]=await Promise.all([
  readAll((from,to)=>s.from('explee_onboarding_sessions').select('id,customer_type,user_id').order('id').range(from,to)),
  readAll((from,to)=>s.from('explee_funnel_events').select('session_id,event_name,properties').order('id').range(from,to)),
 ]);
 const funnel=summarizeExpleeFunnels(funnelSessions,funnelEvents);
 const growth=summarizeBrokerGrowth({profiles:brokerProfiles,branding,listings:listingRecords,purchases:purchaseRecords,subscriptions:subscriptionRecords,leads:leadRecords});
 const since=new Date(Date.now()-14*24*60*60*1000).toISOString().slice(0,10);
 const [funnelSteps,funnelDays]=await Promise.all([
  s.from('funnel_step_conversion').select('step,step_order,people,from_previous,from_visit').order('step_order'),
  s.from('funnel_daily_counts').select('day,event_name,events,people').gte('day',since).order('day',{ascending:false}).limit(200),
 ]);
 type FunnelStep={step:string;step_order:number;people:number|string;from_previous:number|string|null;from_visit:number|string|null};
 type FunnelDay={day:string;event_name:string;events:number|string;people:number|string};
 const acquisitionFunnel:{available:boolean;steps:FunnelStep[];days:FunnelDay[]}=funnelSteps.error||funnelDays.error?{available:false,steps:[],days:[]}:{available:true,steps:(funnelSteps.data??[]).flatMap(r=>r.step==null||r.step_order==null||r.people==null?[]:[{step:r.step,step_order:r.step_order,people:r.people,from_previous:r.from_previous,from_visit:r.from_visit}]),days:(funnelDays.data??[]).flatMap(r=>r.day==null||r.event_name==null?[]:[{day:r.day,event_name:r.event_name,events:r.events??0,people:r.people??0}])};
 return {funnel,growth,acquisitionFunnel,revenue:revenue.data??[],leads:leads.data??[],tickets:tickets.data??[],verifications:verifications.data??[],paidPurchases:paid.count??0,activeSubscriptions:subscriptions.count??0};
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
