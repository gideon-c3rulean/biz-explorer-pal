import { z } from 'zod';
export const growthInputSchema = z.object({
 activeListings: z.number().int().min(0).max(100000),
 averageSuccessFee: z.number().finite().min(0).max(1e9),
 additionalDeals: z.number().int().min(0).max(100000),
}).refine(value => value.additionalDeals <= value.activeListings, 'Additional deals cannot exceed the active listings in this scenario.');
export function commissionScenario(input: z.infer<typeof growthInputSchema>) {
 const value=growthInputSchema.parse(input);
 return { grossCommission: value.averageSuccessFee * value.additionalDeals, assumedCompletionShare: value.activeListings ? value.additionalDeals/value.activeListings : 0 };
}
export const BROKER_MARKET_GUIDANCE: Record<string, {focus:string;detail:string}> = {
 AU:{focus:'Build your next buyer conversation, from Sydney to Perth.',detail:'Present opportunities in AUD with state-based search. Bring your existing buyer book and prepare firm-branded deal documents for your disclosure process.'},
 GB:{focus:'Give your UK business sales a wider buyer audience.',detail:'Present asking prices in GBP and organise opportunities across England, Scotland, Wales and Northern Ireland. Keep your firm identity consistent from profile to deal pack.'},
 US:{focus:'Connect your business listings with acquisition criteria across states.',detail:'Present opportunities in USD with state filters. Compare your buyer mandates with industry, location and asking price before preparing a buyer-ready deal pack.'},
 CA:{focus:'Make your Canadian brokerage easier to discover.',detail:'Present opportunities in CAD and organise your portfolio by province. Keep buyer enquiries and acquisition criteria alongside your listing workflow.'},
 NZ:{focus:'Bring your New Zealand portfolio and buyer book together.',detail:'Present opportunities in NZD with region-based browsing. Import your existing spreadsheet, review private drafts and prepare branded material before disclosure.'},
 SG:{focus:'Put your Singapore opportunities in front of a broader audience.',detail:'Present opportunities in SGD and use regional search. Match your own buyer criteria and review lease, licence and financial information before sharing a deal pack.'},
 IE:{focus:'Grow your Irish brokerage presence beyond a single listing.',detail:'Present opportunities in EUR with province-based browsing. Bring buyer mandates into one workspace and prepare branded documents from accounts you have permission to use.'},
 ZA:{focus:'Keep your South African deal pipeline moving.',detail:'Present opportunities in ZAR and organise listings by province. Review buyer criteria, supporting accounts and disclosure requirements before distributing confidential material.'},
 ID:{focus:'Give your Indonesian portfolio an international-facing presence.',detail:'Present opportunities in IDR with province-based browsing. This page and the current workspace are in English; review local documentation and disclosure requirements with your advisers.'},
};