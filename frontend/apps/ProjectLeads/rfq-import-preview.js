import {parseBoqClipboard} from "./boq-clipboard.js";

export const replyImportFields=[
 ["id","RFQ line ID",true],["quotedPrice","Quoted unit price",true],["quotedCurrencyCode","Quotation currency",true],
 ["quotedLeadTimeDays","Supplier lead time (days)",false],["supplierNote","Supplier note",false]
];

export function buildRfqImportPreview({record,current,currencies,text,mapping,hasHeader=true}){
 if(record.id!==current.id||record.leadId!==current.leadId)throw Error("RFQ preview scope changed.");
 if(record.status!=="SENT"||current.status!=="SENT")throw Error("Only the current Sent RFQ accepts reply imports.");
 const allowed=replyImportFields.map(([key])=>key),columns=Object.values(mapping);
 if(Object.keys(mapping).some(key=>!allowed.includes(key))||columns.some(i=>!Number.isInteger(i)||i<0||i>=80)||new Set(columns).size!==columns.length||
  replyImportFields.some(([key,,required])=>required&&!Object.hasOwn(mapping,key)))throw Error("Map RFQ line ID, quoted price and currency to distinct columns.");
 const rows=parseBoqClipboard(text).slice(hasHeader?1:0);
 if(!rows.length||rows.length>200)throw Error("Paste 1 to 200 reply rows.");
 const snapshot=new Map(record.lines.map(line=>[line.id,line]));
 const latest=new Map(current.lines.map(line=>[line.id,line]));
 const ids=rows.map(cells=>(cells[mapping.id]??"").trim());
 const counts=new Map();
 for(const id of ids)counts.set(id,(counts.get(id)??0)+1);
 const activeCurrencies=new Set(currencies.map(row=>row.code));
 const stale=current.version!==record.version;
 const results=rows.map((cells,index)=>{
  const id=ids[index],before=snapshot.get(id),line=latest.get(id),errors=[];
  const rowNumber=index+(hasHeader?2:1);
  if(!before||!line)errors.push("Unknown or foreign RFQ line.");
  if(id&&counts.get(id)>1)errors.push("Duplicate RFQ line.");
  if(stale||before&&line&&before.version!==line.version)errors.push("RFQ or line revision changed. Reload detail.");
  if(columns.some(column=>cells[column]===undefined))errors.push("Missing mapped column.");
  const raw=key=>(cells[mapping[key]]??"");
  const price=raw("quotedPrice").trim(),currency=raw("quotedCurrencyCode").trim().toUpperCase();
  if(price&&!/^\d{1,14}(?:\.\d{1,4})?$/.test(price))errors.push("Invalid quoted price precision.");
  if(price&&!currency)errors.push("Select a currency for the quoted price.");
  if(currency&&!activeCurrencies.has(currency))errors.push("Unknown or inactive quotation currency.");
  // Normalize decimal text without floating-point arithmetic, matching the reply adapter.
  let quotedPrice=null;
  if(price&&/^\d{1,14}(?:\.\d{1,4})?$/.test(price)){
   const [whole,fraction=""]=price.split(".");
   const tail=fraction.replace(/0+$/,"");
   quotedPrice=whole.replace(/^0+(?=\d)/,"")+(tail?"."+tail:"");
  }
  const patch={id,version:before?.version??null,quotedPrice,quotedCurrencyCode:currency||null};
  if(Object.hasOwn(mapping,"quotedLeadTimeDays")){
   const days=raw("quotedLeadTimeDays").trim();
   if(days&&(!/^\d+$/.test(days)||Number(days)>3650))errors.push("Invalid supplier lead time.");
   patch.quotedLeadTimeDays=days&&/^\d+$/.test(days)&&Number(days)<=3650?Number(days):null;
  }
  if(Object.hasOwn(mapping,"supplierNote")){
   const note=raw("supplierNote");
   if(Array.from(note).length>2000)errors.push("Supplier note exceeds 2000 characters.");
   patch.supplierNote=note;
  }
  return {rowNumber,id,description:before?.description??"",version:before?.version??null,errors,patch:errors.length?null:patch,
   values:{quotedPrice:price,quotedCurrencyCode:currency,quotedLeadTimeDays:Object.hasOwn(mapping,"quotedLeadTimeDays")?raw("quotedLeadTimeDays"):line?.quotedLeadTimeDays??null,
    supplierNote:Object.hasOwn(mapping,"supplierNote")?raw("supplierNote"):line?.supplierNote??null}};
 });
 return {version:record.version,currentVersion:current.version,stale,rows:results,validCount:results.filter(row=>!row.errors.length).length};
}

// Reads only. Import independently revalidates the complete preview before its one mutation.
export async function previewRfqClipboard(repository,record,{text,mapping,hasHeader}){
 const masters=await repository.catalog("suppliers");
 const result=await repository.rfqs({id:record.id,leadId:record.leadId});
 return buildRfqImportPreview({record,current:result.record,currencies:masters.currencies,text,mapping,hasHeader});
}

// Confirmed import uses the existing M4.1 transaction, including its authoritative version checks.
export async function commitRfqClipboard(repository,record,input,confirmed){
 if(!confirmed||confirmed.stale||confirmed.version!==record.version||confirmed.currentVersion!==record.version||
  !confirmed.rows.length||confirmed.validCount!==confirmed.rows.length||confirmed.rows.some(row=>!row.patch||row.errors.length))
  throw Object.assign(Error("Validate every quotation row before importing."),{code:"IMPORT_INVALID"});
 const fresh=await previewRfqClipboard(repository,record,input);
 if(fresh.stale||fresh.rows.some(row=>row.errors.some(error=>error.includes("revision changed"))))
  throw Object.assign(Error("RFQ revision changed. Reload detail before importing."),{code:"PT409"});
 if(fresh.validCount!==fresh.rows.length||JSON.stringify(fresh.rows.map(row=>row.patch))!==JSON.stringify(confirmed.rows.map(row=>row.patch)))
  throw Object.assign(Error("Quotation validation changed. Validate the complete batch again."),{code:"IMPORT_INVALID"});
 // The server checks the same header/line revisions under locks; no retry or rebasing.
 return repository.saveRfqReply({leadId:record.leadId,id:record.id,version:record.version,lines:fresh.rows.map(row=>row.patch)});
}
