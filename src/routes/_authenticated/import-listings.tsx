import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { queryOptions, useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Upload, Download, Check, LoaderCircle } from 'lucide-react';
import { SiteHeader } from '@/components/site/SiteHeader';
import { ListingColumnMapping } from '@/components/site/ListingColumnMapping';
import { Button } from '@/components/ui/button';
import { getListingImports, stageListingImport, confirmListingImport } from '@/lib/imports/listing-sheet.functions';
import { csvCell, sheetInputSchema, suggestFieldMapping, type FieldMapping, type SheetRow, type validateListingSheet } from '@/lib/imports/listing-sheet';
import { pageMeta } from '@/lib/seo';
const options=queryOptions({queryKey:['listing-imports'],queryFn:()=>getListingImports()});
export const Route=createFileRoute('/_authenticated/import-listings')({
 head:()=>{const h=pageMeta({title:'Spreadsheet listing imports — Utopia.Broker',description:'Review your brokerage spreadsheet, download validation reports and confirm private draft listings.',path:'/import-listings'});return {...h,meta:[...h.meta,{name:'robots',content:'noindex,nofollow'}]};},
 loader:({context})=>context.queryClient.ensureQueryData(options),component:ImportPage,
});
function download(name:string,text:string){const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
function ImportPage(){
 const {data:batches}=useSuspenseQuery(options);const stage=useServerFn(stageListingImport);const confirm=useServerFn(confirmListingImport);const cache=useQueryClient();const router=useRouter();
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');const [selected,setSelected]=useState<string|null>(null);
 const [pending,setPending]=useState<{fileName:string;rows:SheetRow[]}|null>(null);
 const [mapping,setMapping]=useState<FieldMapping>({});
 const batch=batches.find(b=>b.id===selected)??batches[0];
 const rows=Array.isArray(batch?.rows) ? batch.rows as ReturnType<typeof validateListingSheet> : [];
 const valid=rows.filter(r=>r.errors.length===0).length;
 async function refresh(){await cache.invalidateQueries({queryKey:options.queryKey});await router.invalidate();}
 async function upload(file:File|undefined){if(!file)return;setBusy(true);setError('');setNotice('');try{
  if(file.size>10*1024*1024)throw new Error('The spreadsheet must be under 10 MB.');
  const x=await import('xlsx');const wb=x.read(await file.arrayBuffer(),{type:'array'});const name=wb.SheetNames[0];const sheet=name?wb.Sheets[name]:undefined;if(!sheet)throw new Error('The spreadsheet is empty.');
  const raw=x.utils.sheet_to_json<SheetRow>(sheet,{defval:'',raw:false});
  const checked=sheetInputSchema.safeParse({file_name:file.name,rows:raw});
  if(!checked.success)throw new Error(raw.length>200?'The spreadsheet must contain at most 200 rows.':raw.length===0?'The spreadsheet is empty.':'Use at most 100 columns and values under 10,000 characters.');
  setPending({fileName:file.name,rows:checked.data.rows});setMapping(suggestFieldMapping([...new Set(raw.flatMap(row=>Object.keys(row)))]));
 }catch(e){setError(e instanceof Error?e.message:'The spreadsheet could not be read.');}finally{setBusy(false);}}
 async function review(){if(!pending)return;setBusy(true);setError('');try{
  const checked=sheetInputSchema.safeParse({file_name:pending.fileName,rows:pending.rows,field_mapping:mapping});
  if(!checked.success)throw new Error(checked.error.issues[0]?.message??'Check the column selections.');
  const saved=await stage({data:checked.data});setSelected(saved.id);setPending(null);await refresh();
 }catch(e){setError(e instanceof Error?e.message:'The import could not be reviewed.');}finally{setBusy(false);}}
 async function approve(){if(!batch)return;setBusy(true);setError('');try{const result=await confirm({data:{id:batch.id}});setNotice(`${result.ids?.length??0} draft listings created. Review them in your dashboard before activation.`);await refresh();}catch(e){setError(e instanceof Error?e.message:'Confirmation failed.');}finally{setBusy(false);}}
 return <div className="min-h-screen bg-background"><SiteHeader/><main className="max-w-6xl mx-auto px-4 py-10">
  <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground">Broker workspace</p><h1 className="text-3xl font-semibold mt-2">Listing imports</h1><p className="mt-2 text-sm text-muted-foreground">Have a single public listing? <Link to="/import-from-url" className="underline">Paste its URL</Link>.</p></div><Button asChild variant="outline"><Link to="/dashboard">Dashboard</Link></Button></div>
  <div className="flex flex-wrap items-center gap-3 my-8"><Button variant="outline" onClick={()=>download('listing-template.csv','title,industry,country,location_city,location_state,price,price_label,summary,description,is_confidential\n"Harbour Coffee",Food & Drink,AU,Sydney,NSW,250000,,"Established coffee business","Owner supplied description",false\n')}><Download className="size-4"/>Template</Button><Button asChild disabled={busy}><label className="cursor-pointer">{busy?<LoaderCircle className="size-4 animate-spin"/>:<Upload className="size-4"/>}Upload spreadsheet<input aria-label="Upload listing spreadsheet" type="file" accept=".csv,.xlsx,.xls" className="sr-only" disabled={busy} onChange={e=>{void upload(e.target.files?.[0]);e.target.value='';}}/></label></Button><span className="text-sm text-muted-foreground">CSV / Excel · up to 200 rows</span></div>
  {error&&<p role="alert" className="text-destructive mb-5">{error}</p>}{notice&&<p role="status" className="text-foreground mb-5">{notice}</p>}
  {pending&&<ListingColumnMapping fileName={pending.fileName} rows={pending.rows} mapping={mapping} busy={busy} onChange={setMapping} onReview={()=>void review()} onCancel={()=>{setPending(null);setError('');}}/>}
  <div className="grid lg:grid-cols-[240px_1fr] gap-8"><aside><h2 className="font-semibold mb-3">Saved imports</h2>{batches.length===0?<p className="text-sm text-muted-foreground">No imports yet.</p>:batches.map(b=><Button key={b.id} variant={b.id===batch?.id?'secondary':'ghost'} className="w-full justify-start mb-2 h-auto whitespace-normal break-all" onClick={()=>setSelected(b.id)}>{b.file_name} · {b.status}</Button>)}</aside>
  <section className="min-w-0">{batch&&<><h2 className="text-xl font-semibold break-all">{batch.file_name}</h2><div className="flex flex-wrap gap-4 mt-4 text-sm"><span>{valid} valid</span><span>{rows.length-valid} need correction</span><span>{batch.status==='committed'?'Confirmed':'Awaiting review'}</span></div><div className="flex flex-wrap gap-3 my-5"><Button variant="outline" onClick={()=>download('import-review.csv',['row,title,status,errors',...rows.map(r=>[r.row,r.listing.title,r.errors.length?'invalid':'valid',r.errors.join('; ')].map(csvCell).join(','))].join('\n'))}><Download className="size-4"/>Review report</Button><Button disabled={busy||Boolean(pending)||valid===0||batch.status==='committed'} onClick={()=>void approve()}><Check className="size-4"/>Confirm {valid} drafts</Button></div>{batch.status!=='committed'&&<p className="text-sm text-muted-foreground mb-5">Creating drafts is free and consumes no active listing slots. Invalid and duplicate rows are excluded. Publication requires paid capacity.</p>}
  <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="border-b border-border"><tr><th className="p-3 text-left">Row</th><th className="p-3 text-left">Listing</th><th className="p-3 text-left">Country</th><th className="p-3 text-left">Review</th></tr></thead><tbody>{rows.map(r=><tr key={r.row} className="border-b border-border"><td className="p-3">{r.row}</td><td className="p-3 min-w-40">{r.listing.title}</td><td className="p-3">{r.listing.country}</td><td className="p-3 min-w-52">{r.errors.join(' ')||'Ready'}</td></tr>)}</tbody></table></div></>}</section></div>
 </main></div>;
}
