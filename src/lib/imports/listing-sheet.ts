import { z } from 'zod';
import { INDUSTRIES } from '../plans';
import { ENABLED_COUNTRIES, getCountry } from '../geo';

export const LISTING_FIELDS = [
 { key: 'title', label: 'Listing title', required: true, aliases: ['business name', 'listing name', 'name'] },
 { key: 'industry', label: 'Industry', required: true, aliases: ['category', 'business category'] },
 { key: 'country', label: 'Country code', required: true, aliases: ['country code', 'market'] },
 { key: 'location_city', label: 'City', required: false, aliases: ['city', 'town'] },
 { key: 'location_state', label: 'State / region', required: false, aliases: ['state', 'region'] },
 { key: 'price', label: 'Asking price', required: false, aliases: ['asking price', 'sale price'] },
 { key: 'price_label', label: 'Price label', required: false, aliases: ['price text'] },
 { key: 'summary', label: 'Summary', required: false, aliases: ['short description'] },
 { key: 'description', label: 'Description', required: false, aliases: ['business description', 'details'] },
 { key: 'is_confidential', label: 'Confidential', required: false, aliases: ['confidential'] },
] as const;
export type ListingField = typeof LISTING_FIELDS[number]['key'];
export type FieldMapping = Partial<Record<ListingField, string>>;
const fieldKeys = LISTING_FIELDS.map(field => field.key) as [ListingField, ...ListingField[]];
export const sheetInputSchema = z.object({
 file_name: z.string().trim().min(1).max(160),
 rows: z.array(z.record(z.union([z.string().max(10000), z.number().finite(), z.boolean(), z.null()])).refine(row => Object.keys(row).length <= 100 && Object.keys(row).every(key => key.length <= 160), 'Use at most 100 columns with short headers.')).min(1).max(200),
 field_mapping: z.record(z.enum(fieldKeys), z.string().min(1).max(160)).optional(),
}).superRefine((data, context) => {
 if (!data.field_mapping) return;
 const sources = Object.values(data.field_mapping);
 if (new Set(sources).size !== sources.length) context.addIssue({ code: 'custom', message: 'Map each spreadsheet column only once.' });
 for (const field of LISTING_FIELDS) {
  const source = data.field_mapping[field.key];
  if (field.required && !source) context.addIssue({ code: 'custom', message: `Choose a column for ${field.label}.` });
  if (source && !data.rows.some(row => Object.hasOwn(row, source))) context.addIssue({ code: 'custom', message: `The column for ${field.label} was not found.` });
 }
});
export type SheetRow = z.infer<typeof sheetInputSchema>['rows'][number];
const normalizeHeader = (value: string) => value.trim().toLowerCase().replace(/[\s_-]+/g, '_');
export function suggestFieldMapping(headers: string[]): FieldMapping {
 const mapping: FieldMapping = {};
 const used = new Set<string>();
 for (const field of LISTING_FIELDS) {
  const candidates = [field.key, ...field.aliases].map(normalizeHeader);
  const header = headers.find(value => !used.has(value) && candidates.includes(normalizeHeader(value)));
  if (header) { mapping[field.key] = header; used.add(header); }
 }
 return mapping;
}
export function mapListingRows(rows: SheetRow[], mapping: FieldMapping): SheetRow[] {
 return rows.map(row => Object.fromEntries(LISTING_FIELDS.map(field => [field.key, mapping[field.key] ? row[mapping[field.key] ?? ''] ?? '' : ''])));
}
export type ExistingListingIdentity = { title: string; country: string; location_city: string | null };
export function listingIdentity(listing: ExistingListingIdentity) {
 const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
 return JSON.stringify([normalize(listing.country), normalize(listing.title), normalize(listing.location_city ?? '')]);
}
export function validateListingSheet(rows: SheetRow[], existing: ExistingListingIdentity[] = []) {
 const seen = new Set<string>();
 const existingKeys = new Set(existing.map(listingIdentity));
 return rows.map((row, index) => {
  const normalized = Object.fromEntries(Object.entries(row).map(([key,value])=>[key.trim().toLowerCase().replace(/\s+/g,'_'),value]));
  const text = (key:string) => String(normalized[key] ?? '').trim();
  const errors:string[] = [];
  const title=text('title'); const country=text('country').toUpperCase(); const industry=text('industry');
  if(title.length<5 || title.length>200) errors.push('Title must contain 5–200 characters.');
  if(!ENABLED_COUNTRIES.some(c=>c.code===country)) errors.push('Use a supported two-letter country code.');
  if(!INDUSTRIES.includes(industry)) errors.push('Industry must match the catalogue.');
  const raw=text('price'); const price=raw ? Number(raw.replace(/,/g,'')) : null;
  if(price!==null && (!Number.isFinite(price)||price<0||price>1e10)) errors.push('Price must be a non-negative number in local currency.');
  const key=listingIdentity({country,title,location_city:text('location_city')});
  if(seen.has(key)) errors.push('Duplicate title, country and city in this sheet.');
  if(existingKeys.has(key)) errors.push('A listing with this title, country and city already exists in your account.');
  seen.add(key);
  const summary=text('summary'); const description=text('description');
  if(summary.length>200) errors.push('Summary exceeds 200 characters.');
  if(description.length>10000) errors.push('Description exceeds 10,000 characters.');
  const confidential=text('is_confidential').toLowerCase();
  if(confidential && !['true','false','yes','no','1','0'].includes(confidential)) errors.push('Confidential must be true or false.');
  return { row: index+2, errors, listing: { title, country, industry, summary:summary||null, description:description||null, location_city:text('location_city')||null, location_state:text('location_state')||null, price_cents:price!==null && Number.isFinite(price) ? Math.round(price*getCountry(country).currencyDivisor) : null, price_label:text('price_label')||null, is_confidential:['true','yes','1'].includes(confidential) } };
 });
}
export function csvCell(value:unknown):string {
 const text=String(value??'');
 return `"${(/^[=+@\-\t\r]/.test(text) ? "'"+text : text).replace(/"/g,'""')}"`;
}
