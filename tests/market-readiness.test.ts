import {describe,test,expect} from 'bun:test';
import {marketReadiness} from '../src/lib/market-readiness';
describe('international commercial readiness',()=>{
 test('international conversions do not approve fixed local pricing',()=>{const markets=marketReadiness();expect(markets.filter(m=>m.approvalRequired)).toHaveLength(8);expect(markets.find(m=>m.country==='AU')?.plans[0]?.audMinor).toBe(20000);});
 test('review uses the existing UK conversion without inventing annual terms',()=>{const uk=marketReadiness().find(m=>m.country==='GB');expect(uk?.plans[0]?.totalMinor).toBe(12480);expect(uk?.approvalRequired).toBe(true);});
});
