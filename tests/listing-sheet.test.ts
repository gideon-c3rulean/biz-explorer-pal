import {describe,test,expect} from 'bun:test';
import {validateListingSheet,sheetInputSchema,csvCell} from '../src/lib/imports/listing-sheet';
const row={title:'Harbour Coffee',industry:'Food & Drink',country:'AU',price:'250,000'};
describe('spreadsheet listing validation',()=>{
 test('local prices use country minor units',()=>{expect(validateListingSheet([row])[0]?.listing.price_cents).toBe(25000000);expect(validateListingSheet([{...row,country:'ID',price:'1000000'}])[0]?.listing.price_cents).toBe(1000000);});
 test('invalid and duplicate rows stay out of the valid set',()=>{const reports=validateListingSheet([row,row,{...row,country:'XX',price:'not a number'}]);expect(reports.filter(r=>r.errors.length===0)).toHaveLength(1);expect(reports[2]?.errors.length).toBe(2);});
 test('imports reject more than 200 rows',()=>{expect(sheetInputSchema.safeParse({file_name:'deals.csv',rows:Array.from({length:201},()=>row)}).success).toBe(false);});
 test('confidential listings retain their confidential flag',()=>{expect(validateListingSheet([{...row,is_confidential:true}])[0]?.listing.is_confidential).toBe(true);});
 test('CSV report cannot execute spreadsheet formulas',()=>{expect(csvCell('=HYPERLINK("evil")')).toBe('"\'=HYPERLINK(""evil"")"');});
});
