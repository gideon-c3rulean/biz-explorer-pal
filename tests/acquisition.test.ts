import {describe,test,expect} from 'bun:test';
import {recommendBrokerPlan,quoteBrokerPlan,qualificationSchema,safeReturnPath} from '../src/lib/acquisition';
describe('broker acquisition commercial safeguards',()=>{
 test('entry recommendation uses the existing $200 AUD monthly catalogue',()=>{expect(recommendBrokerPlan(5,2).plan?.code).toBe('sub-base');expect(quoteBrokerPlan('sub-base','AU').amount).toBe(20000);});
 test('volume above published allowances requires review instead of invented pricing',()=>{expect(recommendBrokerPlan(101,1)).toEqual({plan:null,required:101,needsReview:true});});
 test('UK quote retains the existing GBP currency calculation',()=>{expect(quoteBrokerPlan('sub-base','GB').currency).toBe('GBP');expect(quoteBrokerPlan('sub-base','GB').total).toBe(12480);});
 test('qualification rejects unsupported markets',()=>{expect(qualificationSchema.safeParse({brokerage_name:'Example',country:'XX',broker_type:'independent',agent_count:1,active_listings:0,new_listings_monthly:0,markets:[],categories:[],channels:'',current_platforms:'',joining_reason:'Import listings',marketing_consent:false}).success).toBe(false);});
 test('registration cannot redirect to another origin',()=>{expect(safeReturnPath('//attacker.example')).toBe('/dashboard');expect(safeReturnPath('/onboarding')).toBe('/onboarding');});
});
