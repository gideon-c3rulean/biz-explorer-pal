import {describe,test,expect} from 'bun:test';
import {validateListingSheet,sheetInputSchema,csvCell,suggestFieldMapping,mapListingRows} from '../src/lib/imports/listing-sheet';
const row={title:'Harbour Coffee',industry:'Food & Drink',country:'AU',price:'250,000'};
describe('spreadsheet listing validation',()=>{
 test('local prices use country minor units',()=>{expect(validateListingSheet([row])[0]?.listing.price_cents).toBe(25000000);expect(validateListingSheet([{...row,country:'ID',price:'1000000'}])[0]?.listing.price_cents).toBe(1000000);});
 test('invalid and duplicate rows stay out of the valid set',()=>{const reports=validateListingSheet([row,row,{...row,country:'XX',price:'not a number'}]);expect(reports.filter(r=>r.errors.length===0)).toHaveLength(1);expect(reports[2]?.errors.length).toBe(2);});
 test('imports reject more than 200 rows',()=>{expect(sheetInputSchema.safeParse({file_name:'deals.csv',rows:Array.from({length:201},()=>row)}).success).toBe(false);});
 test('confidential listings retain their confidential flag',()=>{expect(validateListingSheet([{...row,is_confidential:true}])[0]?.listing.is_confidential).toBe(true);});
 test('CSV report cannot execute spreadsheet formulas',()=>{expect(csvCell('=HYPERLINK("evil")')).toBe('"\'=HYPERLINK(""evil"")"');});
 test('custom source columns map into the existing listing fields',()=>{
  const mapping=suggestFieldMapping(['Business Name','Category','Market','City','Asking Price']);
  const mapped=mapListingRows([{'Business Name':'Harbour Coffee',Category:'Food & Drink',Market:'AU',City:'Sydney','Asking Price':'250000'}],mapping);
  expect(validateListingSheet(mapped)[0]?.listing).toMatchObject({title:'Harbour Coffee',industry:'Food & Drink',country:'AU',location_city:'Sydney',price_cents:25000000});
 });
 test('required column mappings cannot be omitted',()=>{
  expect(sheetInputSchema.safeParse({file_name:'deals.csv',rows:[row],field_mapping:{title:'title',industry:'industry'}}).success).toBe(false);
 });
 test('one source column cannot supply two listing fields',()=>{
  expect(sheetInputSchema.safeParse({file_name:'deals.csv',rows:[row],field_mapping:{title:'title',industry:'industry',country:'country',summary:'title'}}).success).toBe(false);
 });
 test('existing account listings are excluded regardless of case or repeated spaces',()=>{
  const reports=validateListingSheet([{...row,title:'  HARBOUR   Coffee ',location_city:'Sydney'}],[{title:'Harbour Coffee',country:'AU',location_city:' sydney '}]);
  expect(reports.filter(report=>report.errors.length===0)).toHaveLength(0);
 });
 test('same title in a different market remains eligible',()=>{
  expect(validateListingSheet([{...row,country:'NZ'}],[{title:row.title,country:'AU',location_city:null}]).filter(report=>report.errors.length===0)).toHaveLength(1);
 });
});
