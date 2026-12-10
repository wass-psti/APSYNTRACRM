// Supplier-facing document projection: never include existing commercial replies or internal audit records.
export const rfqResponseColumns=["RFQ line ID","Description","Quantity","Unit","Context note","Quoted unit price","Currency","Lead time days","Supplier note"];
export function buildRfqRequest(record){
 if(!record||!record.rfqNo||!record.lead?.name||!record.supplier?.name||!Number.isSafeInteger(record.version)||record.version<1||
  !Array.isArray(record.lines)||!record.lines.length||record.lines.length>200||record.lines.length!==record.lineCount)throw Error("Invalid RFQ document snapshot.");
 const seen=new Set();
 const lines=record.lines.map(line=>{
  if(typeof line.id!=="string"||!/^[0-9a-f-]{36}$/i.test(line.id)||seen.has(line.id)||line.rfqId!==record.id||
   typeof line.quantity!=="string"||!/^\d{1,14}(?:\.\d{1,4})?$/.test(line.quantity))throw Error("Invalid RFQ document line.");
  seen.add(line.id);
  return {id:line.id,description:String(line.description??""),quantity:line.quantity,unit:String(line.unit??""),note:String(line.note??"")};
 });
 return {id:record.id,rfqNo:record.rfqNo,revision:record.version,status:record.status,supplier:record.supplier.name,
  lead:record.lead.name,leadNo:record.lead.leadNo??"",currency:record.currencyRequestedCode??"",dueDate:record.replyDueDate??"",notes:record.notes??"",lines};
}
const text=value=>String(value??"");
// Follow the original RFQ CSV contract: quote all fields and neutralize spreadsheet formulas.
function spreadsheetCell(value){
 const raw=text(value);const safe=/^[\s]*[=+\-@]/.test(raw)?"'"+raw:raw;
 return '"'+safe.replace(/"/g,'""')+'"';
}
export function rfqResponseTemplate(request,delimiter=","){
 if(![",","\t"].includes(delimiter))throw Error("Invalid response template delimiter.");
 const rows=[rfqResponseColumns,...request.lines.map(line=>[line.id,line.description,line.quantity,line.unit,line.note,"","","",""])];
 return rows.map(row=>row.map(spreadsheetCell).join(delimiter)).join("\r\n")+"\r\n";
}
export function rfqDocumentFilename(request,extension){
 if(!["pdf","csv","tsv"].includes(extension))throw Error("Invalid document format.");
 return request.rfqNo.replace(/[^A-Za-z0-9_-]/g,"-")+"-r"+request.revision+(extension==="pdf"?"-request":"-response")+"."+extension;
}
export function buildRfqRequestDefinition(request){
 const label=(name,value)=>[{text:name,bold:true,color:"#475569",fontSize:8},{text:text(value)||"Not specified",margin:[0,2,0,8]}];
 const headings=["RFQ line ID","Description / context note","Quantity","Unit"].map(value=>({text:value,bold:true,fillColor:"#e2e8f0"}));
 return {pageSize:"A4",pageMargins:[36,42,36,42],defaultStyle:{font:"Roboto",fontSize:9,color:"#172033"},
  info:{title:"Request for Quotation "+request.rfqNo,subject:"RFQ revision "+request.revision},
  footer:(page,total)=>({margin:[36,10,36,0],columns:[{text:request.rfqNo+" · Revision "+request.revision,fontSize:8},{text:"Page "+page+" of "+total,alignment:"right",fontSize:8}]}),
  content:[
   {text:"REQUEST FOR QUOTATION",fontSize:20,bold:true,margin:[0,0,0,8]},
   {text:request.rfqNo+" · Revision "+request.revision+" · "+request.status,bold:true,margin:[0,0,0,14]},
   {columns:[{stack:[...label("Supplier",request.supplier),...label("Lead reference",[request.leadNo,request.lead].filter(Boolean).join(" · "))]},
    {stack:[...label("Requested currency",request.currency),...label("Reply due date",request.dueDate)]}]},
   ...label("Request notes",request.notes),
   {text:"Requested items",fontSize:12,bold:true,margin:[0,8,0,6]},
   {table:{headerRows:1,widths:[130,"*",65,44],body:[headings,...request.lines.map(line=>[line.id,{stack:[{text:line.description},...(line.note?[{text:line.note,color:"#475569",margin:[0,4,0,0]}]:[])]},{text:line.quantity,alignment:"right"},line.unit])]},layout:"lightHorizontalLines"},
   {text:"Complete the matching response spreadsheet using the exact RFQ line IDs. Provide quoted unit price, currency, lead time in days and supplier notes.",margin:[0,12,0,0]},
   {text:"Generated from the recorded RFQ revision. Downloading this document does not issue, send or finalize the RFQ.",fontSize:8,color:"#475569",margin:[0,8,0,0]}
  ]};
}
// Reuse the existing bundled PDF engine. No new dependency or external service.
export async function createRfqRequestPdf(request){
 // Source modules and the generated host are one directory level apart.
 const directory=new URL(".",import.meta.url);
 const engine=new URL(directory.pathname.endsWith("/generated/")?"../../../vendor/frt-pdf-engine.js":"../../vendor/frt-pdf-engine.js",directory);
 const {default:pdfMake}=await import(/* @vite-ignore */ engine.href);
 return pdfMake.createPdf(buildRfqRequestDefinition(request)).getBlob();
}
export async function readRfqRequest(repository,record){
 const result=await repository.rfqs({id:record.id,leadId:record.leadId});
 if(result.record.id!==record.id||result.record.leadId!==record.leadId||result.record.version!==record.version)throw Error("RFQ revision changed. Reload detail before generating documents.");
 return buildRfqRequest(result.record);
}
