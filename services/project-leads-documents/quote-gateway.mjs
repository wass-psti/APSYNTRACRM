import {createHash,randomUUID} from "node:crypto";
import {validateDocument} from "./gateway.mjs";
import {DocumentError} from "./errors.mjs";
import {createQuotePdf,quoteReference} from "../../frontend/apps/ProjectLeads/lead-quotes.js";
import {quoteDocxBytes} from "../../frontend/apps/ProjectLeads/quote-docx.js";

const pdfMime="application/pdf",docxMime="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const mailbox="http://127.0.0.1:8025";
export function createDisposableQuoteDelivery(databaseUrl,env=process.env){
 // Original disposable-only Mailpit contract; production customer delivery is not enabled.
 let db;
 try{db=new URL(databaseUrl);}catch{return null;}
 if(env.CI!=="true"||env.PLPDE_SYNTHETIC_COSTING!=="true"||env.RFQ_TEST_MAIL_URL!==mailbox||!["127.0.0.1","localhost"].includes(db.hostname))return null;
 async function mail(path,init){
  let response;
  try{response=await fetch(mailbox+path,{...init,redirect:"error",signal:AbortSignal.timeout(5000)});}catch{throw new DocumentError("Disposable quotation mailbox unavailable.",503);}
  if(!response.ok)throw new DocumentError("Disposable quotation mailbox rejected the request.",503);
  return response;
 }
 return {
  async deliver(recipient,reference,pdf){
   if(!/^[^\s@]+@(?:[a-z0-9-]+\.)*example\.test$/i.test(recipient))throw new DocumentError("Synthetic example.test recipient required.",400);
   await mail("/api/v1/send",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({From:{Name:"PLPDE test quotations",Email:"quotations@example.test"},To:[{Email:recipient}],Subject:reference,Text:"Please find attached quotation "+reference+".",Attachments:[{Filename:pdf.filename,ContentType:pdf.mimeType,Content:pdf.bytes.toString("base64")}]})});
   const inbox=await (await mail("/api/v1/messages?limit=100")).json();
   for(const message of inbox.messages.filter(x=>x.Subject===reference)){
    const detail=await (await mail("/api/v1/message/"+encodeURIComponent(message.ID))).json();
    if(!detail.To.some(x=>x.Address.toLowerCase()===recipient.toLowerCase()))continue;
    const part=detail.Attachments.find(x=>x.FileName===pdf.filename);
    if(!part)continue;
    const bytes=Buffer.from(await (await mail("/api/v1/message/"+encodeURIComponent(message.ID)+"/part/"+encodeURIComponent(part.PartID))).arrayBuffer());
    if(hash(bytes)===pdf.checksum)return {delivery:"CAPTURED_BY_DISPOSABLE_MAILBOX",messageId:message.ID,recipient,filename:pdf.filename,checksum:pdf.checksum};
   }
   throw new DocumentError("Disposable mailbox attachment could not be verified.",503);
  }
 };
}
async function render(record){
 const reference=quoteReference(record),issued={...record,status:"SENT"};
 return [
  {filename:reference+".pdf",mimeType:pdfMime,bytes:Buffer.from(await (await createQuotePdf(issued)).arrayBuffer())},
  {filename:reference+".docx",mimeType:docxMime,bytes:Buffer.from(quoteDocxBytes(issued))}
 ];
}
export function createQuoteGateway({database,scanner,storage,journal,delivery=null,renderDocuments=render}){
 return {
  async download(quoteId,format){
   if(!["pdf","docx"].includes(format))throw new DocumentError("Select PDF or DOCX.",400);
   const object=await database.object(quoteId,format);
   return {contract:"project-leads-quote-issued-link-v1",workspaceId:object.workspaceId,crmUserId:object.crmUserId,quoteId,format,filename:object.filename,mimeType:object.mimeType,checksum:object.checksum,sizeBytes:object.sizeBytes,url:storage.downloadUrl(object.storageKey,object.filename,false),expiresInSeconds:300};
  },
  async issue(quoteId,input){
   if(!delivery||!journal)throw new DocumentError("Actual customer email delivery is deferred.",503);
   const staged=[];let deliveryAttempted=false,committed=false;
   try{
    const receipt=await database.issue(quoteId,input,async prepared=>{
     const reference=quoteReference(prepared.quote);
     const rendered=await renderDocuments(prepared.quote);
     if(rendered.length!==2)throw Error("Both quotation documents required.");
     for(const file of rendered){
      const doc=validateDocument({originalname:file.filename,mimetype:file.mimeType,size:file.bytes.length,buffer:file.bytes});
      const key="quote/"+quoteId+"/"+randomUUID();
      await scanner.scan(doc.bytes);
      await journal.begin(key);
      const saved={...doc,storageKey:key,sizeBytes:doc.bytes.length,putCompleted:false};
      staged.push(saved);
      await storage.put(key,doc.bytes,doc.mimeType);
      saved.putCompleted=true;
     }
     const pdf=staged.find(x=>x.mimeType===pdfMime);
     if(!pdf)throw Error("Original PDF required.");
     deliveryAttempted=true;
     const verified=await delivery.deliver(prepared.recipient,reference,pdf);
     return {files:staged.map(({filename,mimeType,checksum,storageKey,sizeBytes})=>({filename,mimeType,checksum,storageKey,sizeBytes})),delivery:verified};
    });
    committed=true;
    for(const file of staged)await journal.complete(file.storageKey);
    return receipt;
   }catch(error){
    // Never delete possibly committed or delivered files; no automatic retry.
    if(!committed)for(const file of staged){
     if(!deliveryAttempted&&file.putCompleted&&error.definitelyRolledBack===true){
      try{await storage.remove(file.storageKey);await journal.complete(file.storageKey);}catch{await journal.report({key:file.storageKey,reason:"storage-cleanup-failed"});}
     }else await journal.report({key:file.storageKey,reason:file.putCompleted?"commit-outcome-unknown":"put-outcome-unknown"});
    }
    throw error;
   }
  }
 };
}
