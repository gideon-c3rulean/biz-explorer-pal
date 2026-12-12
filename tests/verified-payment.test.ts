import {describe,test,expect} from 'bun:test';
import {verifiedCheckout} from '../src/lib/billing/verified-payment';
const paid={payment_status:'paid',currency:'aud',amount_total:22000,metadata:{user_id:'af86a47f-e4df-43bd-a84c-7cdf44d4384a',plan_code:'single-listing',plan_kind:'single',standard:'1',boosted:'0',currency:'AUD',amount_cents:'22000'}};
describe('verified payment safeguards',()=>{
 test('historical single listing payments retain A$220 inclusive',()=>{expect(verifiedCheckout(paid).amount_cents).toBe(22000);});
 test('new private listings require exactly A$249 in approved AUD checkout',()=>{const next={...paid,amount_total:24900,metadata:{...paid.metadata,plan_code:'private_listing_180d',amount_cents:'24900',country_code:'AU',catalogue_version:'2026-12'}};expect(verifiedCheckout(next).amount_cents).toBe(24900);expect(()=>verifiedCheckout({...next,metadata:{...next.metadata,amount_cents:'22000'},amount_total:22000})).toThrow('Amount');});
 test('complete but unpaid sessions never grant credits',()=>{expect(()=>verifiedCheckout({...paid,payment_status:'unpaid'})).toThrow('not paid');});
 test('allowances cannot exceed the catalogue',()=>{expect(()=>verifiedCheckout({...paid,metadata:{...paid.metadata,standard:'1000'}})).toThrow('allowances');});
 test('currency and paid totals must match the catalogue',()=>{expect(()=>verifiedCheckout({...paid,amount_total:1})).toThrow('amount');});
});
