import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useMarket } from './MarketSwitcher';
import { commissionScenario, growthInputSchema } from '@/lib/broker-growth';
import { ArrowRight } from 'lucide-react';
export function BrokerGrowthCalculator(){
 const {country}=useMarket();
 const [values,setValues]=useState({activeListings:10,averageSuccessFee:25000,additionalDeals:1});
 const parsed=growthInputSchema.safeParse(values);
 const result=parsed.success?commissionScenario(parsed.data):null;
 const errorMessage=parsed.success?'':parsed.error.issues[0]?.message;
 const money=(amount:number)=>new Intl.NumberFormat(country.currencyLocale,{style:'currency',currency:country.currency,maximumFractionDigits:0}).format(amount);
 return <section className="border-y border-border bg-secondary/40"><div className="mx-auto max-w-6xl px-5 py-16 grid lg:grid-cols-2 gap-12">
 <div><p className="text-sm text-muted-foreground">Your growth scenario</p><h2 className="text-3xl font-medium mt-3">What could one more completed deal mean?</h2><p className="text-muted-foreground mt-4 leading-7">Explore the gross commission opportunity using your own assumptions. Buyer exposure has value only if it leads to a completed deal.</p>
 <div className="grid sm:grid-cols-3 gap-4 mt-8">{([{key:'activeListings',label:'Active listings'},{key:'averageSuccessFee',label:`Average success fee (${country.currency})`},{key:'additionalDeals',label:'Additional completed deals'}] as const).map(field=><div key={field.key}><Label htmlFor={field.key}>{field.label}</Label><Input id={field.key} type="number" min={0} step={1} value={values[field.key]} className="mt-2" onChange={e=>{setValues({...values,[field.key]:Number(e.target.value)});window.__lovableEvents?.track?.('project.growth_calculator_changed',{field:field.key,country:country.code});}}/></div>)}</div></div>
 <div className="lg:border-l border-border lg:pl-12 flex flex-col justify-center"><p className="text-sm text-muted-foreground">Illustrative additional gross commission</p><output aria-live="polite" className="text-4xl font-medium mt-3 block">{result?money(result.grossCommission):'—'}</output><p className="text-sm text-muted-foreground mt-4 leading-6">{result?`${values.additionalDeals} additional completed deal${values.additionalDeals===1?'':'s'} × ${money(values.averageSuccessFee)} average fee. Before costs and tax; no time period or conversion uplift is assumed.`:errorMessage}</p><p className="text-xs text-muted-foreground mt-3">A scenario, not a forecast or a promise of enquiries, deals or revenue.</p><Button asChild className="mt-6 self-start"><Link to="/auth" search={{mode:'signup',account:'broker',country:country.code,redirect:'/onboarding'}} onClick={()=>window.__lovableEvents?.track?.('project.broker_cta_clicked',{placement:'calculator',destination:'signup'})}>Join for free<ArrowRight className="size-4"/></Link></Button></div>
 </div></section>;
}