import { Link } from '@tanstack/react-router';
import { ArrowUpRight, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { nextActivationStep, allowanceGuidance } from '@/lib/activation-guidance';

type Props = {
  next: ReturnType<typeof nextActivationStep>;
  allowance: ReturnType<typeof allowanceGuidance>;
  onPlans: () => void;
};
export function ActivationGuidance({ next, allowance, onPlans }: Props) {
  return <section className="mb-8 border-b border-border pb-7" aria-labelledby="next-action-heading">
    <div className="flex flex-wrap justify-between items-start gap-5">
      <div className="min-w-0 flex-1 basis-64"><p className="text-xs font-mono text-brand">NEXT ACTION</p><h2 id="next-action-heading" className="text-xl font-medium mt-2">{next.title}</h2><p className="text-sm text-muted-foreground leading-6 mt-2 max-w-2xl">{next.detail}</p></div>
      <Button asChild variant="outline" className="max-w-full whitespace-normal h-auto min-h-10 py-2"><Link to={next.to}>{next.action}<ArrowRight className="size-4 shrink-0"/></Link></Button>
    </div>
    {allowance && <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-base font-medium">Your listing allowance is nearly used</h3>
      <p className="text-sm text-muted-foreground leading-6 mt-2">{allowance.standardRemaining} standard listings and {allowance.boostedRemaining} boosted upgrades remain in your current subscription period.</p>
      {allowance.plan ? <p className="text-sm text-muted-foreground leading-6 mt-2">Compare {allowance.plan.name}: {allowance.plan.standard} standard listings and {allowance.plan.boosted} boosted upgrades per month. Review current prices and configured taxes before purchasing.</p> : <p className="text-sm text-muted-foreground leading-6 mt-2">Your usage needs a review against the published catalogue. No custom price or extra capacity has been assumed.</p>}
      <p className="text-xs text-muted-foreground mt-2">Recommendation appears at 80% usage of a current allowance. This does not change your plan or consume any credits.</p>
      <Button asChild variant="ghost" className="mt-3 px-0"><Link to="/pricing" onClick={onPlans}>Compare current plans<ArrowUpRight className="size-4"/></Link></Button>
    </div>}
  </section>;
}