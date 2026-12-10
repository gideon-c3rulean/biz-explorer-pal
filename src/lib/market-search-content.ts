export type MarketSearchContent = { title: string; buyer: string; broker: string };
const content: Record<string, MarketSearchContent> = {
  US: {
    title: 'Buying a business in the United States',
    buyer: 'Compare opportunities by state, industry and asking price in USD. Review the stated revenue and EBITDA alongside the description, then contact the seller to request supporting financials and discuss the next steps.',
    broker: 'Bring your buyer spreadsheet into Buyer Book and match acquisition criteria to your listings. Use Deal Desk to prepare a teaser, financial workbook and information memorandum in your firm’s branding.',
  },
  SG: {
    title: 'Finding a business for sale in Singapore',
    buyer: 'Browse Singapore opportunities in SGD and narrow your search by region and industry. Compare asking prices and published earnings, then ask the seller about the lease, operating licences and what is included in the sale.',
    broker: 'Use your existing buyer list to compare acquisition criteria with Singapore listings. Prepare a branded deal pack and review the financial assumptions before sharing it with a prospective buyer.',
  },
  IE: {
    title: 'Finding a business for sale in Ireland',
    buyer: 'Browse Irish opportunities in EUR, with county and industry filters. Compare published asking prices and earnings, then request the supporting accounts and clarify the premises, assets and terms included in the sale.',
    broker: 'Match your buyer book with Irish listings and prepare a branded teaser, information memorandum and financial workbook. Review the underlying accounts and any proposed add-backs before distributing a deal.',
  },
  ZA: {
    title: 'Finding a business for sale in South Africa',
    buyer: 'Explore South African opportunities in ZAR and filter by province or industry. Compare the published figures, then ask the seller for supporting accounts, lease details and the scope of the business being offered.',
    broker: 'Match acquisition criteria from your buyer spreadsheet with South African listings. Prepare branded documents for review and keep confidential financial material within your firm’s existing disclosure process.',
  },
};
export function getMarketSearchContent(code: string): MarketSearchContent | undefined {
  return content[code];
}
