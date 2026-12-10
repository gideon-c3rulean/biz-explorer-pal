import {describe,test,expect} from 'bun:test';
import {verifiedCheckout} from '../src/lib/billing/verified-payment';
const paid={payment_status:'paid',currency:'aud',amount_total:22000,metadata:{user_id:'af86a47f-e4df-43bd-a84c-7cdf44d4384a',plan_code:'single-listing',plan_kind:'single',standard:'1',boosted:'0',currency:'AUD',amount_cents:'22000'}};
describe('verified payment safeguards',()=>{
 test('single listings retain the approved $200 AUD ex-tax price',()=>{expect(verifiedCheckout(paid).amount_cents).toBe(22000);});
 test('complete but unpaid sessions never grant credits',()=>{expect(()=>verifiedCheckout({...paid,payment_status:'unpaid'})).toThrow('not paid');});
 test('allowances cannot exceed the catalogue',()=>{expect(()=>verifiedCheckout({...paid,metadata:{...paid.metadata,standard:'1000'}})).toThrow('allowances');});
 test('currency and paid totals must match the catalogue',()=>{expect(()=>verifiedCheckout({...paid,amount_total:1})).toThrow('amount');});
});
