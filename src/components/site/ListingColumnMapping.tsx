import { LISTING_FIELDS, type FieldMapping, type SheetRow } from '@/lib/imports/listing-sheet';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { ArrowRight, X } from 'lucide-react';

type Props = {
 fileName: string;
 rows: SheetRow[];
 mapping: FieldMapping;
 busy: boolean;
 onChange: (mapping: FieldMapping) => void;
 onReview: () => void;
 onCancel: () => void;
};
export function ListingColumnMapping({ fileName, rows, mapping, busy, onChange, onReview, onCancel }: Props) {
 const headers = [...new Set(rows.flatMap(row => Object.keys(row)))];
 const ready = LISTING_FIELDS.every(field => !field.required || Boolean(mapping[field.key]));
 return <section aria-label="Match spreadsheet columns" className="border-y border-border py-6 mb-8">
  <div className="flex items-start justify-between gap-4 mb-5">
   <div className="min-w-0"><h2 className="text-xl font-semibold">Match columns</h2><p className="text-sm text-muted-foreground mt-2 break-all">{fileName} · {rows.length} rows</p></div>
   <Button variant="ghost" size="icon" aria-label="Cancel column matching" disabled={busy} onClick={onCancel}><X className="size-4"/></Button>
  </div>
  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
   {LISTING_FIELDS.map(field => {
    const source = mapping[field.key];
    const example = source ? rows.find(row => row[source] !== '' && row[source] !== null)?.[source] : undefined;
    const index = source ? headers.indexOf(source) : -1;
    return <div key={field.key} className="min-w-0">
     <label id={`column-${field.key}`} className="block text-sm font-medium mb-2">{field.label}{field.required ? ' *' : ''}</label>
     <Select disabled={busy} value={index >= 0 ? String(index) : 'omit'} onValueChange={value => {
      const next = { ...mapping };
      const header = value === 'omit' ? undefined : headers[Number(value)];
      if (header) next[field.key] = header;
      else delete next[field.key];
      onChange(next);
     }}>
      <SelectTrigger aria-labelledby={`column-${field.key}`} className="w-full"><SelectValue/></SelectTrigger>
      <SelectContent><SelectItem value="omit">{field.required ? 'Choose column' : 'Not imported'}</SelectItem>{headers.map((header, i) => <SelectItem key={header} value={String(i)} disabled={LISTING_FIELDS.some(other => other.key !== field.key && mapping[other.key] === header)}>{header}</SelectItem>)}</SelectContent>
     </Select>
     <p className="text-xs text-muted-foreground mt-2 truncate h-4" title={String(example ?? '')}>{example === undefined ? '—' : String(example)}</p>
    </div>;
   })}
  </div>
  <div className="flex flex-wrap items-center gap-4 mt-6"><Button disabled={busy || !ready} onClick={onReview}>Review import<ArrowRight className="size-4"/></Button><span className="text-xs text-muted-foreground">* Required</span></div>
 </section>;
}