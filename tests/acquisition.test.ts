import {describe,test,expect} from 'bun:test';
import {recommendBrokerPlan,quoteBrokerPlan,qualificationSchema,safeReturnPath} from '../src/lib/acquisition';
describe('broker acquisition commercial safeguards',()=>{
 test('entry recommendation uses the authorised A$99 AUD monthly catalogue',()=>{expect(recommendBrokerPlan(5,2).plan?.code).toBe('broker_solo_monthly');expect(quoteBrokerPlan('broker_solo_monthly','AU').amount).toBe(9900);});
 test('volume above published allowances requires review instead of invented pricing',()=>{expect(recommendBrokerPlan(101,1)).toEqual({plan:null,required:101,needsReview:true});});
 test('UK quote stays AUD until local prices are approved',()=>{expect(quoteBrokerPlan('broker_solo_monthly','GB').currency).toBe('AUD');expect(quoteBrokerPlan('broker_solo_monthly','GB').total).toBe(9900);});
 test('qualification rejects unsupported markets',()=>{expect(qualificationSchema.safeParse({brokerage_name:'Example',country:'XX',broker_type:'independent',agent_count:1,active_listings:0,new_listings_monthly:0,markets:[],categories:[],channels:'',current_platforms:'',joining_reason:'Import listings',marketing_consent:false}).success).toBe(false);});
 test('registration cannot redirect to another origin',()=>{expect(safeReturnPath('//attacker.example')).toBe('/dashboard');expect(safeReturnPath('/onboarding')).toBe('/onboarding');});
});
