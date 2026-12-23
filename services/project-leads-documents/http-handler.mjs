import {createClientDocumentGateway,documentLimit} from "./gateway.mjs";
import {DocumentError} from "./errors.mjs";
import {createQuoteGateway} from "./quote-gateway.mjs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(message,status=400)=>{throw new DocumentError(message,status);};
async function readBounded(request,limit){
 const length=request.headers.get("content-length");
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))fail("Request exceeds document limit",413);
 if(!request.body)fail("Request body required");
 const reader=request.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();fail("Request exceeds document limit",413);}chunks.push(Buffer.from(value));}}
 finally{reader.releaseLock();}
 return Buffer.concat(chunks,size);
}
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
function errorResponse(error){
 const code=error?.sqlstate??error?.code;
 if(code==="PT409")return json({message:"Document version changed. Refresh the library before uploading again."},409);
 if(code==="PT404")return json({message:"Document unavailable for this client."},404);
 if(code==="42501")return json({message:"Document access unavailable."},403);
 if(code==="28000")return json({message:"Reauthenticate."},401);
 if(code==="22023")return json({message:"Invalid document request."},400);
 if(error instanceof DocumentError&&[400,401,403,404,409,413,503].includes(error.status))return json({message:error.message},error.status);
 return json({message:"Document service unavailable. Refresh before retrying an upload."},503);
}
// Mounted only by an explicitly configured private runtime. No production route is installed here.
// Identity comes exclusively from the GoTrue-verified bearer and existing signed SQL context.
export function createDocumentRequestHandler({verifySession,databaseFor,scanner,storage,extractText,reconcile,journal=null,quoteDelivery=null}){
 return async request=>{
  try{
   if(request.method!=="POST")return json({message:"Method not allowed"},405);
   const claims=await verifySession(request.headers.get("authorization"));
   const params=new URL(request.url).searchParams;
   const workspace=params.get("workspace"),rfq=params.get("rfq"),legacyClient=params.get("client"),quote=params.get("quote"),tender=params.get("tender"),operation=params.get("operation");
   if(tender!==null){
    if(quote!==null||rfq!==null||legacyClient!==null||!uuid.test(workspace??"")||!uuid.test(tender))fail("Invalid tender scope");
    const version=params.get("expectedVersion");
    if(operation==="upload"&&(!/^[1-9]\d{0,9}$/.test(version??"")||Number(version)>=2147483647))fail("Invalid tender version");
    const database=databaseFor(claims,workspace,{ownerType:"pre_bid",revision:version===null?null:Number(version)});
    const gateway=createClientDocumentGateway({database,scanner,storage,extractText,reconcile,journal,ownerType:"pre_bid"});
    if(operation==="upload"){
     await database.scope(tender,true);
     const buffer=await readBounded(request,documentLimit);
     return json(await gateway.upload(tender,"OTHER",Number(version),{originalname:params.get("filename"),mimetype:request.headers.get("content-type"),size:buffer.length,buffer}));
    }
    if(operation!=="download")fail("Invalid tender operation");
    let body;try{body=JSON.parse((await readBounded(request,4096)).toString("utf8"));}catch{fail("Invalid tender document request");}
    const link=await gateway.download(tender,body?.attachmentId,false);
    return json({contract:"project-leads-tender-document-link-v1",workspaceId:workspace,crmUserId:claims.sub,tenderId:tender,attachmentId:body.attachmentId,preview:false,...link});
   }
   if(quote!==null){
    if(rfq!==null||legacyClient!==null||!uuid.test(workspace??"")||!uuid.test(quote))fail("Invalid quotation document scope");
    const database=databaseFor(claims,workspace,{ownerType:"quote"});
    const gateway=createQuoteGateway({database,scanner,storage,journal,delivery:quoteDelivery});
    let body;
    try{body=JSON.parse((await readBounded(request,4096)).toString("utf8"));}catch{fail("Invalid quotation request");}
    if(!body||typeof body!=="object"||Array.isArray(body))fail("Invalid quotation request");
    if(operation==="download")return json(await gateway.download(quote,body.format));
    if(operation!=="issue"||!uuid.test(body.leadId??"")||!uuid.test(body.contactId??"")||![body.leadVersion,body.quoteVersion].every(n=>Number.isInteger(n)&&n>0&&n<=2147483647))fail("Invalid quotation issue request");
    return json(await gateway.issue(quote,body));
   }
   if(rfq!==null&&legacyClient!==null)fail("Ambiguous document owner");
   const ownerType=rfq!==null?"rfq":"library_client",client=rfq??legacyClient;
   const revision=params.get("rfqRevision");
   if(ownerType==="rfq"&&operation==="upload"&&(!/^[1-9]\d{0,9}$/.test(revision??"")||Number(revision)>2147483647))fail("Invalid RFQ revision");
   if(!uuid.test(workspace??"")||!uuid.test(client??""))fail("Invalid document scope");
   const database=databaseFor(claims,workspace,{ownerType,revision:revision===null?null:Number(revision)});
   const gateway=createClientDocumentGateway({database,scanner,storage,extractText,reconcile,journal,ownerType});
   let result;
   if(operation==="upload"){
    const expected=params.get("expectedVersion"),filename=params.get("filename"),category=params.get("category");
    if(!/^(0|[1-9]\d{0,9})$/.test(expected??"")||!filename||filename.length>1024)fail("Invalid document upload");
    // Reject invalid signed scope before reading a potentially large request.
    await database.scope(client,true);
    const buffer=await readBounded(request,documentLimit);
    result=await gateway.upload(client,category,Number(expected),{originalname:filename,mimetype:request.headers.get("content-type"),size:buffer.length,buffer});
   }else if(operation==="search"||operation==="download"){
    let body;
    const bytes=await readBounded(request,4096);
    try{body=JSON.parse(bytes.toString("utf8"));}catch{fail("Invalid document request");}
    if(!body||typeof body!=="object"||Array.isArray(body))fail("Invalid document request");
    if(operation==="search")result=await gateway.search(client,body.query??"",body.limit??25,body.cursor??null);
    else {
     const link=await gateway.download(client,body.attachmentId,body.preview??false);
     result={contract:ownerType==="rfq"?"project-leads-rfq-document-link-v1":"project-leads-client-document-link-v1",workspaceId:workspace,[ownerType==="rfq"?"rfqId":"clientId"]:client,crmUserId:claims.sub,attachmentId:body.attachmentId,preview:body.preview??false,...link};
    }
   }else fail("Unknown document operation");
   return json(result);
  }catch(error){return errorResponse(error);}
 };
}
