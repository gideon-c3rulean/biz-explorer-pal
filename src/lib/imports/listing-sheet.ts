import { z } from 'zod';
import { INDUSTRIES } from '../plans';
import { ENABLED_COUNTRIES, getCountry } from '../geo';

export const sheetInputSchema = z.object({ file_name: z.string().trim().min(1).max(160), rows: z.array(z.record(z.union([z.string().max(10000), z.number(), z.boolean(), z.null()]))).min(1).max(200) });
export type SheetRow = z.infer<typeof sheetInputSchema>['rows'][number];
export function validateListingSheet(rows: SheetRow[]) {
 const seen = new Set<string>();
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
  const key=`${country}:${title.toLowerCase()}:${text('location_city').toLowerCase()}`;
  if(seen.has(key)) errors.push('Duplicate title, country and city in this sheet.');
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
