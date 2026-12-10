import { describe,expect,test } from 'bun:test';
import { commissionScenario,growthInputSchema } from '../src/lib/broker-growth';
describe('illustrative broker commission',()=>{
 test('gross opportunity is entered fee multiplied by entered additional deals',()=>{expect(commissionScenario({activeListings:10,averageSuccessFee:25000,additionalDeals:2}).grossCommission).toBe(50000);});
 test('active listings do not multiply the commission again',()=>{expect(commissionScenario({activeListings:20,averageSuccessFee:25000,additionalDeals:2}).grossCommission).toBe(50000);});
 test('zero additional deals produce no additional commission',()=>{expect(commissionScenario({activeListings:10,averageSuccessFee:25000,additionalDeals:0}).grossCommission).toBe(0);});
 test('scenario cannot close more deals than its active portfolio',()=>{expect(growthInputSchema.safeParse({activeListings:1,averageSuccessFee:25000,additionalDeals:2}).success).toBe(false);});
});