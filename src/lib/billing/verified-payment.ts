import { z } from 'zod';
import { findPlan } from '../plans';
import { COUNTRIES, priceInCountry, taxFor } from '../geo';
export const checkoutMetadataSchema=z.object({user_id:z.string().uuid(),plan_code:z.string().min(1),plan_kind:z.enum(['single','pack','sub']),standard:z.coerce.number().int().nonnegative(),boosted:z.coerce.number().int().nonnegative(),currency:z.string().length(3),amount_cents:z.coerce.number().int().nonnegative(),explee_session_id:z.string().uuid().optional(),customer_type:z.enum(['broker','private_seller']).optional()});
export function verifiedCheckout(session:{metadata:unknown;payment_status:string;currency:string|null;amount_total:number|null}){
 if(session.payment_status!=='paid')throw new Error('Payment is not paid.');
 const m=checkoutMetadataSchema.parse(session.metadata);const {kind,plan}=findPlan(m.plan_code);
 if(!plan && kind!=='single')throw new Error('Unknown plan.');
 const standard=plan?.standard??1;const boosted=plan?.boosted??0;
 if(m.plan_kind!==kind||m.standard!==standard||m.boosted!==boosted)throw new Error('Plan allowances do not match the catalogue.');
 if(session.currency?.toUpperCase()!==m.currency.toUpperCase()||session.amount_total!==m.amount_cents)throw new Error('Payment amount or currency does not match.');
 const country=COUNTRIES.find(c=>c.currency===m.currency.toUpperCase());
 if(!country)throw new Error('Unknown payment currency.');
 const authored=plan?.priceCents??20000;
 const expected=Math.round(priceInCountry(authored,country.code)*(1+taxFor(country.code).rate));
 if(m.amount_cents!==expected)throw new Error('Amount does not match the current catalogue quote.');
 return {...m,standard,boosted,currency:m.currency.toUpperCase()};
}
