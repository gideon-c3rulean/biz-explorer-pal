import { test, expect } from 'bun:test';
import { assertPlanFits } from '../src/lib/commerce-capacity';
import { requireProductOffer } from '../src/lib/commerce-catalogue';
test('Solo allows exactly 5 active listings and one seat, never six listings', () => {
 const solo=requireProductOffer('broker_solo_monthly'); expect(()=>assertPlanFits(solo,5,1)).not.toThrow(); expect(()=>assertPlanFits(solo,6,1)).toThrow('Pause listings');
});
test('Growth allows three users, not four', () => { const plan=requireProductOffer('broker_growth_monthly'); expect(()=>assertPlanFits(plan,15,3)).not.toThrow(); expect(()=>assertPlanFits(plan,15,4)).toThrow('Remove colleagues'); });
test('Scale permits 40 active listings and ten users', () => { const plan=requireProductOffer('broker_scale_monthly'); expect(()=>assertPlanFits(plan,40,10)).not.toThrow(); expect(()=>assertPlanFits(plan,41,10)).toThrow(); expect(()=>assertPlanFits(plan,40,11)).toThrow(); });
