import { test, expect } from 'bun:test';
import { summarizeExpleeFunnels } from '../src/lib/explee-reporting';
test('broker and seller conversion is separate and duplicate events do not duplicate paid sessions',()=>{
 const sessions=[{id:'b',customer_type:'broker',user_id:'one'},{id:'s',customer_type:'private_seller',user_id:'two'},{id:'unqualified',customer_type:'broker',user_id:null}];
 const events=['business_identification_completed','checkout_started','payment_succeeded','payment_succeeded','subscription_activated'].map(event_name=>({session_id:'b',event_name,properties:{}}));
 const rows=summarizeExpleeFunnels(sessions,events);expect(rows[0]?.eligible).toBe(1);expect(rows[0]?.paid).toBe(1);expect(rows[0]?.activated).toBe(1);expect(rows[0]?.paidConversion).toBe(1);expect(rows[1]?.paidConversion).toBeNull();
});
test('cancelled checkout is not a payment or activation',()=>{const rows=summarizeExpleeFunnels([{id:'s',customer_type:'private_seller',user_id:null}],['business_identification_completed','checkout_started','payment_failed'].map(event_name=>({session_id:'s',event_name,properties:{reason:'checkout_abandoned'}})));expect(rows[1]?.abandoned).toBe(1);expect(rows[1]?.paid).toBe(0);expect(rows[1]?.activated).toBe(0);});
