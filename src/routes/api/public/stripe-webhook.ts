import { createFileRoute } from '@tanstack/react-router';
import Stripe from 'stripe';
import { verifiedCheckout } from '@/lib/billing/verified-payment';
export const Route=createFileRoute('/api/public/stripe-webhook')({server:{handlers:{POST:async({request})=>{
 const secret=process.env['STRIPE_WEBHOOK_SECRET'];const key=process.env['STRIPE_SECRET_KEY'];
 if(!secret||!key)return new Response('Payment notifications are not configured',{status:503});
 const signature=request.headers.get('stripe-signature');if(!signature)return new Response('Signature required',{status:400});
 if(Number(request.headers.get('content-length')??0)>1024*1024)return new Response('Payload too large',{status:413});
 const raw=await request.text();if(raw.length>1024*1024)return new Response('Payload too large',{status:413});
 const stripe=new Stripe(key,{httpClient:Stripe.createFetchHttpClient()});let event:Stripe.Event;
 try{event=await stripe.webhooks.constructEventAsync(raw,signature,secret,undefined,Stripe.createSubtleCryptoProvider());}catch{return new Response('Invalid signature',{status:400});}
 try{
  if(event.type==='checkout.session.completed'||event.type==='checkout.session.async_payment_succeeded'){
   const session=event.data.object;
   if(session.payment_status!=='paid')return Response.json({received:true,awaiting_payment:true});
   const m=verifiedCheckout(session);
   const subId=typeof session.subscription==='string'?session.subscription:session.subscription?.id??null;
   let periodEnd:string|null=null;
   if(subId){const sub=await stripe.subscriptions.retrieve(subId);const item=sub.items.data[0];if(item)periodEnd=new Date(item.current_period_end*1000).toISOString();}
   const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
   const {error}=await supabaseAdmin.rpc('apply_verified_checkout',{p_event_id:event.id,p_session_id:session.id,p_user_id:m.user_id,p_plan_code:m.plan_code,p_kind:m.plan_kind,p_standard:m.standard,p_boosted:m.boosted,p_amount:m.amount_cents,p_currency:m.currency,p_explee_session_id:m.explee_session_id??null,...(subId ? {p_subscription_id:subId}:{}),...(typeof session.customer==='string' ? {p_customer_id:session.customer}:{}),...(periodEnd ? {p_period_end:periodEnd}:{})});
   if(error)throw new Error('Payment transaction failed');
  }else if(event.type==='customer.subscription.deleted'){
   const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
   const {error}=await supabaseAdmin.from('subscriptions').update({status:'cancelled',updated_at:new Date().toISOString()}).eq('stripe_subscription_id',event.data.object.id);
   if(error)throw new Error('Subscription cancellation failed');
  }
  return Response.json({received:true});
 }catch{console.error('Verified payment event processing failed',{eventId:event.id,type:event.type});return new Response('Payment event processing failed',{status:500});}
}}}});
