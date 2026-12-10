import {WORK_MANAGEMENT_WORKSPACE_ID,isWorkspaceId} from "../../workspace-identity.js";
const categories=["DATASHEET","DRAWING","QUOTATION","PHOTO","CORRESPONDENCE","OTHER"];
export const documentCategories=Object.freeze(categories);
const maxBytes=5*1024*1024;
const roles=["admin","sales_estimator","engineer","viewer"];
const previewTypes=["application/pdf","image/png","image/jpeg"];
export const supportsDocumentPreview=type=>previewTypes.includes(type);
const date=value=>typeof value==="string"&&Number.isFinite(Date.parse(value));
const rowValid=row=>isWorkspaceId(row?.id)&&isWorkspaceId(row.fileId)&&typeof row.filename==="string"&&categories.includes(row.category)&&Number.isSafeInteger(row.fileVersion)&&row.fileVersion>0&&typeof row.mimeType==="string"&&Number.isSafeInteger(row.sizeBytes)&&row.sizeBytes>=8&&row.sizeBytes<=maxBytes&&typeof row.checksum==="string"&&/^[0-9a-f]{64}$/.test(row.checksum)&&date(row.scannedAt)&&date(row.createdAt)&&typeof row.contentIndexed==="boolean";

// Explicitly supplied only after the approved private gateway is bound to the CRM origin.
// Do not infer an endpoint or send a bearer to an arbitrary external URL.
export function createClientDocumentTransport({auth,workspaceId,endpoint,storageOrigin,origin=globalThis.location?.origin,isCurrent=()=>true,fetchImpl=fetch,disposableQuoteDelivery=false}){
 const base=new URL(endpoint,origin),storage=new URL(storageOrigin);
 if(base.origin!==origin||base.username||base.password||base.hash||base.search||storage.username||storage.password||storage.pathname!=="/"||storage.search||storage.hash||
   (storage.protocol!=="https:"&&!(storage.protocol==="http:"&&["127.0.0.1","localhost"].includes(storage.hostname))))throw Error("Document runtime binding invalid.");
 const userId=auth.userId;let closed=false;
 function check(){if(closed||!isCurrent()||!auth.isSignedIn||auth.userId!==userId||!isWorkspaceId(userId)||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID)throw Error("Project Leads session changed or unavailable.");}
 async function request(client,operation,body,extra={},rfqRevision=null,quoteScope=false){
  check();if(!isWorkspaceId(client))throw Error("Invalid client identity.");
  const token=await auth.token();check();if(typeof token!=="string"||!token)throw Error("User session required.");
  const url=new URL(base);url.search=new URLSearchParams({workspace:workspaceId,...(quoteScope==="tender"?{tender:client}:quoteScope?{quote:client}:rfqRevision===null?{client}:{rfq:client,rfqRevision:String(rfqRevision)}),operation,...extra});
  const upload=operation==="upload";
  let response;
  try{response=await fetchImpl(url,{method:"POST",headers:{authorization:"Bearer "+token,"content-type":upload?body.type:"application/json"},body:upload?body:JSON.stringify(body),redirect:"error",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(60000)});}catch{throw Error("Document service unavailable. Refresh before retrying an upload.");}
  check();
  let result;try{result=await response.json();}catch{throw Error("Document service response unavailable.");}
  if(!response.ok){
   const messages={400:"Invalid or rejected document. Select a supported clean file.",401:"Session unavailable. Reopen Project Leads.",403:"Document access unavailable.",404:"Document no longer available.",409:"Document version changed. Refresh before uploading again.",413:"Document exceeds 5 MiB.",503:"Document service unavailable. Refresh before retrying an upload."};
   throw Object.assign(Error(messages[response.status]??"Document request failed."),{status:response.status});
  }
  if(result.workspaceId!==workspaceId||result[quoteScope==="tender"?"tenderId":quoteScope?"quoteId":rfqRevision===null?"clientId":"rfqId"]!==client||result.crmUserId!==userId)throw Error("Unexpected signed document scope.");
  if(operation!=="download"&&(!isWorkspaceId(result.actor?.id)||!roles.includes(result.actor.role)||result.actor.commercial!==["admin","sales_estimator"].includes(result.actor.role)))throw Error("Unexpected document actor.");
  return result;
 }
 function scoped(rfqRevision=null){
 const prefix=rfqRevision===null?"project-leads-client-document":"project-leads-rfq-document";
 const valid=row=>rowValid(row)&&(rfqRevision===null||(row.category==="QUOTATION"&&Number.isSafeInteger(row.rfqVersion)&&row.rfqVersion>0));
 return {
  close(){closed=true;},
  forRfq(version){if(!Number.isSafeInteger(version)||version<1)throw Error("Invalid RFQ revision.");return scoped(version);},
  async uploadTender(id,version,file){
   if(!Number.isSafeInteger(version)||version<1||!file||typeof file.name!=="string"||file.size<12||file.size>maxBytes||!["application/pdf","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"].includes(file.type))throw Error("Select PDF, DOCX or XLSX up to 5 MiB.");
   const result=await request(id,"upload",file,{expectedVersion:String(version),filename:file.name},null,"tender");
   if(result.contract!=="project-leads-tender-document-commit-v1"||result.tender?.id!==id||result.tender.version!==version+1||!Array.isArray(result.tender.documents)||!result.tender.documents.some(d=>d.current&&d.sizeBytes===file.size))throw Error("Unexpected tender upload receipt. Refresh before retrying.");
   return result.tender;
  },
  async downloadTender(id,attachmentId){
   if(!isWorkspaceId(attachmentId))throw Error("Invalid tender document.");
   const result=await request(id,"download",{attachmentId},{},null,"tender");
   const link=new URL(result.url);
   if(result.contract!=="project-leads-tender-document-link-v1"||result.attachmentId!==attachmentId||result.preview!==false||result.expiresInSeconds!==300||link.origin!==storage.origin||link.username||link.password||link.hash||link.searchParams.get("X-Amz-Expires")!=="300"||!link.searchParams.has("X-Amz-Signature"))throw Error("Unexpected tender document link.");
   return {url:link.href};
  },
  quoteDeliveryEnabled:disposableQuoteDelivery===true,
  async issueQuote(quoteId,input){
   if(!disposableQuoteDelivery)throw Error("Actual customer email delivery is deferred.");
   if(!isWorkspaceId(input?.leadId)||!isWorkspaceId(input?.contactId)||![input.leadVersion,input.quoteVersion].every(n=>Number.isSafeInteger(n)&&n>0))throw Error("Invalid quotation issue request.");
   const result=await request(quoteId,"issue",input,{},null,true);
   if(result.contract!=="project-leads-quote-issue-v1"||!result.actor.commercial||result.quote?.id!==quoteId||result.quote?.status!=="SENT"||result.quote.version!==input.quoteVersion+1||result.lead?.id!==input.leadId||result.lead.version!==input.leadVersion+1||result.delivery?.delivery!=="CAPTURED_BY_DISPOSABLE_MAILBOX")throw Error("Unexpected quotation issuance receipt. Refresh before retrying.");
   return result;
  },
  async issuedQuote(quoteId,format){
   if(!["pdf","docx"].includes(format))throw Error("Select PDF or DOCX.");
   const result=await request(quoteId,"download",{format},{},null,true);
   const link=new URL(result.url);
   const mime=format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.wordprocessingml.document";
   if(result.contract!=="project-leads-quote-issued-link-v1"||result.format!==format||result.mimeType!==mime||typeof result.filename!=="string"||!result.filename.endsWith("."+format)||!/^[0-9a-f]{64}$/.test(result.checksum)||!Number.isSafeInteger(result.sizeBytes)||result.sizeBytes<8||result.sizeBytes>maxBytes||result.expiresInSeconds!==300||link.origin!==storage.origin||link.username||link.password||link.hash||link.searchParams.get("X-Amz-Expires")!=="300"||!link.searchParams.has("X-Amz-Signature"))throw Error("Unexpected original quotation document link.");
   return {url:link.href,filename:result.filename,checksum:result.checksum,sizeBytes:result.sizeBytes};
  },
  async search(client,{query="",limit=25,cursor=null}={}){
   if(typeof query!=="string"||query.length>120||!Number.isInteger(limit)||limit<1||limit>100)throw Error("Invalid document page.");
   const result=await request(client,"search",{query,limit,cursor},{},rfqRevision);
   if(result.contract!==prefix+"s-v1"||!Array.isArray(result.items)||result.items.length>limit||!result.items.every(valid)||!(result.nextCursor===null||(isWorkspaceId(result.nextCursor?.id)&&Number.isSafeInteger(result.nextCursor.fileVersion)&&result.nextCursor.fileVersion>0&&date(result.nextCursor.createdAt))))throw Error("Unexpected document listing.");
   return result;
  },
  async upload(client,{category,expectedVersion,file}){
   if(!categories.includes(category)||!Number.isSafeInteger(expectedVersion)||expectedVersion<0||!file||typeof file.name!=="string"||file.size<8||file.size>maxBytes)throw Error("Select a supported file up to 5 MiB.");
   const result=await request(client,"upload",file,{category,expectedVersion:String(expectedVersion),filename:file.name},rfqRevision);
   if(result.contract!==prefix+"-commit-v1"||!valid(result.document)||(rfqRevision!==null&&result.document.rfqVersion!==rfqRevision)||result.document.fileVersion!==expectedVersion+1||result.document.category!==category||result.document.sizeBytes!==file.size)throw Error("Unexpected document upload receipt. Refresh before retrying.");
   return result;
  },
  async download(client,attachmentId,preview=false){
   if(!isWorkspaceId(attachmentId)||typeof preview!=="boolean")throw Error("Invalid document retrieval.");
   const result=await request(client,"download",{attachmentId,preview},{},rfqRevision);
   const link=new URL(result.url);
   if(result.contract!==prefix+"-link-v1"||result.attachmentId!==attachmentId||result.preview!==preview||result.expiresInSeconds!==300||link.origin!==storage.origin||link.username||link.password||link.hash||link.searchParams.get("X-Amz-Expires")!=="300"||!link.searchParams.has("X-Amz-Signature"))throw Error("Unexpected private document link.");
   return {url:link.href,expiresInSeconds:300};
  }
 };
 }
 return scoped();
}
