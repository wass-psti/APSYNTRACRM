// Exact comparison of source decimals, including historical fractional precision.
export function decimalParts(value){
 const m=/^(-?)(\d+)(?:\.(\d+))?$/.exec(String(value??''));
 if(!m)return null;
 const fraction=m[3]||'';
 return {units:BigInt(m[1]+m[2]+fraction),scale:fraction.length};
}
export function compareOrderDecimals(a,b){
 return compareParts(decimalParts(a),decimalParts(b));
}
function compareParts(x,y){
 if(!x||!y)return null;
 if(x.scale===y.scale)return x.units===y.units?0:x.units>y.units?1:-1;
 const scale=Math.max(x.scale,y.scale);
 const left=x.units*10n**BigInt(scale-x.scale),right=y.units*10n**BigInt(scale-y.scale);
 return left===right?0:left>right?1:-1;
}
// Prepare the bounds once for each projection. Never cache signed row data between reads.
export function createAmountFilter(filters){
 if(!filters.minAmount&&!filters.maxAmount)return ()=>true;
 const min=decimalParts(filters.minAmount),max=decimalParts(filters.maxAmount);
 return row=>{
  const amount=decimalParts(row.po_amount);
  return Boolean(amount)&&(!min||compareParts(amount,min)>=0)&&(!max||compareParts(amount,max)<=0);
 };
}
export function matchesAmount(row,filters){
 return createAmountFilter(filters)(row);
}
function compareIds(a,b){
 return String(a.id).localeCompare(String(b.id));
}
function sortByAmount(rows){
 const entries=rows.map(row=>({row,amount:decimalParts(row.po_amount)}));
 entries.sort((a,b)=>{
  const currency=String(a.row.currency??'').localeCompare(String(b.row.currency??''));
  if(currency)return currency;
  const result=a.amount&&b.amount?compareParts(b.amount,a.amount):Number(!a.amount)-Number(!b.amount);
  return result||compareIds(a.row,b.row);
 });
 return entries.map(entry=>entry.row);
}
export function sortOrderRows(rows,sort){
 if(!sort||sort==='received-desc')return rows;
 if(sort==='amount-desc')return sortByAmount(rows);
 if(sort==='po-asc'){
  const collator=new Intl.Collator(undefined,{numeric:true});
  return [...rows].sort((a,b)=>collator.compare(String(a.po_number??''),String(b.po_number??''))||compareIds(a,b));
 }
 return [...rows].sort((a,b)=>{
  let result=0;
  if(sort==='received-asc'){
   if(!a.date_received||!b.date_received)result=Number(!a.date_received)-Number(!b.date_received);
   else result=a.date_received.localeCompare(b.date_received);
  }
  return result||compareIds(a,b);
 });
}
export const orderPageSize=section=>section==='all-orders'?50:25;
export function orderTablePage(rows,page=0,size=25){
 const pages=Math.max(1,Math.ceil(rows.length/size));
 const index=Math.max(0,Math.min(Number.isInteger(page)?page:0,pages-1));
 return {rows:rows.slice(index*size,(index+1)*size),page:index,pages,total:rows.length};
}
const exportFields=['id','record_kind','source_key','po_number','client_name','historical_client_name','currency','status','source_status','archived','source_archive_state','po_amount','procurement_expenses','gross_profit','financial_basis','company','industry','account_manager','date_received','delivery_date','revision'];
function csvCell(value){
 let s=String(value??'');
 // Formula injection prevention for spreadsheet consumers. Negative decimal values remain numeric.
 if(/^[\s\u0000-\u001f]*[=+@-]/.test(s)&&!/^-[0-9]+(?:\.[0-9]+)?$/.test(s))s="'"+s;
 if(/^[\t\r\n]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
export function orderExportCsv(rows){
 return '\uFEFF'+[exportFields.join(','),...rows.map(row=>exportFields.map(key=>csvCell(row[key])).join(','))].join('\r\n')+'\r\n';
}
