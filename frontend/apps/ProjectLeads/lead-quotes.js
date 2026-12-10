import {isWorkspaceId} from "../../workspace-identity.js";
export const quoteStatuses=["DRAFT","PENDING_APPROVAL","SENT","ACCEPTED","REJECTED","EXPIRED","SUPERSEDED"];
export const quoteOperations=["create","update","revise","request_approval","approve","return_draft","decide","complete_followup"];
const text=v=>typeof v==="string"?v:v===null?null:(()=>{throw Error("Invalid customer text");})();
const decimal=v=>typeof v==="string"&&/^-?\d+(?:\.\d+)?$/.test(v);
const amount=v=>{if(!decimal(v))throw Error("Invalid quotation amount");return v;};
const revision=v=>Number.isSafeInteger(v)&&v>0;
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v);
export function customerQuote(s,allowIncomplete=false){
 if(!s||s.schemaVersion!==1||typeof s.showNotes!=="boolean"||!Array.isArray(s.lines)||!Number.isInteger(s.minorUnit)||s.minorUnit<0||s.minorUnit>4||!date(s.validityDate)||!(/^[A-Z]{3}$/).test(s.currencyCode))throw Error("Invalid customer quotation snapshot.");
 const fields=["leadName","clientName","clientAddress","contactName","letterheadName","letterheadAddress","designObjectives","scopeIn","scopeOut","taxName","taxRate","paymentTerms","deliveryTerms","exclusions"];
 const result={schemaVersion:1,...Object.fromEntries(fields.map(key=>[key,text(s[key]??null)])),currencyCode:s.currencyCode,minorUnit:s.minorUnit,validityDate:s.validityDate,showNotes:s.showNotes};
 result.lines=s.lines.map(line=>{
  if(!isWorkspaceId(line.boqLineId)||!Number.isInteger(line.position)||!decimal(line.quantity))throw Error("Invalid customer quotation line.");
  return {boqLineId:line.boqLineId,position:line.position,section:text(line.section??null),description:text(line.description),partNo:text(line.partNo??null),quantity:line.quantity,unit:text(line.unit),note:s.showNotes?text(line.note??null):null,sellingUnitPrice:allowIncomplete&&line.sellingUnitPrice===null?null:amount(line.sellingUnitPrice),lineTotal:allowIncomplete&&line.lineTotal===null?null:amount(line.lineTotal)};
 });
 if(s.totals===null&&allowIncomplete)result.totals=null;
 else result.totals={subtotal:amount(s.totals?.subtotal),taxTotal:amount(s.totals?.taxTotal),grandTotal:amount(s.totals?.grandTotal)};
 return result;
}
function quoteRecord(row,commercial,leadId){
 if(!isWorkspaceId(row?.id)||!isWorkspaceId(row.leadId)||(leadId&&row.leadId!==leadId)||!revision(row.version)||!revision(row.revision)||typeof row.quoteNo!=="string"||!quoteStatuses.includes(row.status)||!["subtotal","taxTotal","grandTotal","taxRate"].every(k=>decimal(row[k])))throw Error("Invalid quotation record.");
 if(!commercial&&["costTotal","marginTotal","marginPct","markupPct","fxSnapshot","taxRuleSnapshot"].some(k=>Object.hasOwn(row,k)))throw Error("Unexpected commercial quotation fields.");
 if(row.customerSnapshot!==null)customerQuote(row.customerSnapshot);
 return row;
}
export function validateQuotes(result,leadId,quoteId,offset,limit){
 if(!Number.isInteger(result.count)||result.count<0||result.offset!==offset||result.limit!==limit||!Array.isArray(result.items)||result.items.length>limit||!Array.isArray(result.followUps)||new Set(result.items.map(x=>x?.id)).size!==result.items.length||(leadId?result.lead?.id!==leadId||!revision(result.lead.version):result.lead!==null))throw Error("Invalid quotation page.");
 result.items.forEach(row=>quoteRecord(row,result.actor.commercial,leadId));
 if(quoteId&&(result.items.length!==1||result.items[0].id!==quoteId))throw Error("Invalid quotation identity.");
 if(result.followUps.some(f=>!isWorkspaceId(f.id)||!isWorkspaceId(f.quoteId)||!revision(f.version)||!["SCHEDULED","COMPLETED","CANCELLED"].includes(f.status)))throw Error("Invalid quotation follow-up.");
 return result;
}
export function validateQuotePreview(result,id,version){
 if(result.leadId!==id||result.leadVersion!==version||!result.actor.commercial||typeof result.ready!=="boolean"||!Array.isArray(result.blockers)||result.blockers.some(x=>typeof x!=="string")||result.ready!==(result.blockers.length===0))throw Error("Invalid quotation preview.");
 customerQuote(result.customerSnapshot,!result.ready);return result;
}
export function validateQuoteWrite(result,id,op,recordId,version){
 if(result.lead?.id!==id||result.lead.version!==(op==="complete_followup"?version:version+1)||result.operation!==op||!isWorkspaceId(result.recordId)||(!["create","revise"].includes(op)&&result.recordId!==recordId))throw Error("Invalid quotation mutation receipt.");
 quoteRecord(result.quote,true,id);if(op!=="complete_followup"&&result.quote.id!==result.recordId)throw Error("Invalid quotation mutation identity.");return result;
}
export const emptyQuoteFields={showNotes:false,validityDate:"",paymentTerms:"",deliveryTerms:"",exclusions:"",letterheadName:"",letterheadAddress:""};
export function quoteFields(record){
 const s=record?.customerSnapshot;if(!s)return {...emptyQuoteFields};
 return Object.fromEntries(Object.keys(emptyQuoteFields).map(key=>[key,s[key]??emptyQuoteFields[key]]));
}
export function quoteSnapshotFields(record){
 const s=record.customerSnapshot;
 return Object.fromEntries(Object.keys(emptyQuoteFields).map(key=>[key,s[key]??(key==="showNotes"?false:null)]));
}
export function equalDecimal(a,b){
 if(!decimal(a)||!decimal(b))return false;
 const normalized=v=>{
  const negative=v.startsWith("-"),[whole,fraction=""]=v.replace(/^-/,"").split(".");
  const w=whole.replace(/^0+(?=\d)/,""),f=fraction.replace(/0+$/,"");
  return (negative&&(w!=="0"||f)?"-":"")+w+(f?"."+f:"");
 };
 return normalized(a)===normalized(b);
}
export function quoteReference(row){return row.quoteNo+"-R"+row.revision;}
export function buildQuotePdfDefinition(record){
 const s=customerQuote(record.customerSnapshot),reference=quoteReference(record);
 const value=v=>v??"";
 const label=(k,v)=>({stack:[{text:k,bold:true,fontSize:8,color:"#475569"},{text:value(v),margin:[0,2,0,8]}]});
 const headings=["Description","Qty","Unit","Unit price","Total"].map(v=>({text:v,bold:true,fillColor:"#e2e8f0"}));
 return {pageSize:"A4",pageMargins:[36,42,36,42],defaultStyle:{font:"Roboto",fontSize:9,color:"#172033"},info:{title:"Quotation "+reference},
 footer:(page,total)=>({margin:[36,10,36,0],columns:[{text:reference,fontSize:8},{text:"Page "+page+" of "+total,alignment:"right",fontSize:8}]}),
 content:[{text:s.letterheadName||"QUOTATION",fontSize:18,bold:true}, {text:value(s.letterheadAddress),margin:[0,0,0,12]}, {text:"QUOTATION "+reference+" · "+record.status,fontSize:14,bold:true,margin:[0,0,0,10]},
 {columns:[{stack:[label("Client",s.clientName),label("Address",s.clientAddress),label("Contact",s.contactName)]},{stack:[label("Project",s.leadName),label("Valid through",s.validityDate),label("Currency",s.currencyCode)]}]},
 label("Design objectives",s.designObjectives),label("Scope included",s.scopeIn),label("Scope excluded",s.scopeOut),
 {table:{headerRows:1,widths:["*",35,40,65,65],body:[headings,...s.lines.map(x=>[{stack:[{text:x.description},...(x.partNo?[{text:x.partNo}]:[]),...(x.note?[{text:x.note}]:[])]},x.quantity,x.unit,{text:x.sellingUnitPrice,alignment:"right"},{text:x.lineTotal,alignment:"right"}])]},layout:"lightHorizontalLines"},
 {stack:[{text:"Subtotal: "+s.currencyCode+" "+s.totals.subtotal,alignment:"right"},{text:value(s.taxName)+" ("+value(s.taxRate)+"%): "+s.totals.taxTotal,alignment:"right"},{text:"Grand total: "+s.currencyCode+" "+s.totals.grandTotal,bold:true,alignment:"right",fontSize:12}],margin:[0,12,0,12]},
 label("Payment terms",s.paymentTerms),label("Delivery terms",s.deliveryTerms),label("Exclusions",s.exclusions)]};
}
export async function createQuotePdf(record){
 const directory=new URL(".",import.meta.url);
 const engine=new URL(directory.pathname.endsWith("/generated/")?"../../../vendor/frt-pdf-engine.js":"../../vendor/frt-pdf-engine.js",directory);
 const {default:pdfMake}=await import(/* @vite-ignore */ engine.href);
 return pdfMake.createPdf(buildQuotePdfDefinition(record)).getBlob();
}
