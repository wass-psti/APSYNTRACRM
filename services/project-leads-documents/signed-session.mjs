// Private runtime adapter. Reuses the CRM GoTrue verification + signed SQL session pattern.
import {DocumentError} from "./errors.mjs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createSessionVerifier({authUrl,publishableKey,fetchImpl=fetch}){
 const base=new URL(authUrl);
 if(base.protocol!=="https:"&&!(base.protocol==="http:"&&["127.0.0.1","localhost"].includes(base.hostname)))throw new Error("Invalid auth origin");
 if(base.username||base.password||base.search||base.hash||!publishableKey)throw new Error("Invalid auth configuration");
 const endpoint=new URL(base.pathname.replace(/\/$/,"")+"/user",base.origin);
 return async authorization=>{
  if(typeof authorization!=="string"||!/^Bearer [A-Za-z0-9._-]{50,8192}$/.test(authorization))throw new DocumentError("User session required",401);
  const token=authorization.slice(7);
  let claims;
  try{const parts=token.split(".");if(parts.length!==3)throw Error();claims=JSON.parse(Buffer.from(parts[1],"base64url").toString("utf8"));}catch{throw new DocumentError("Invalid user token",401);}
  if(!uuid.test(claims?.sub??"")||!uuid.test(claims?.session_id??"")||claims.role!=="authenticated")throw new DocumentError("Authenticated session required",401);
  let response;
  try{response=await fetchImpl(endpoint,{headers:{authorization,apikey:publishableKey},redirect:"error",signal:AbortSignal.timeout(10000)});}catch{throw new DocumentError("Authentication temporarily unavailable",503);}
  if(!response.ok)throw new DocumentError(response.status===401||response.status===403?"Reauthenticate":"Authentication temporarily unavailable",response.status===401||response.status===403?401:503);
  let user;
  try{user=await response.json();}catch{throw new DocumentError("Auth response invalid",503);}
  if(user?.id!==claims.sub||user.is_anonymous===true)throw new DocumentError("Verified user required",403);
  return Object.freeze({sub:claims.sub,session_id:claims.session_id,role:"authenticated"});
 };
}

// The caller provides the established server-only postgres.js connection.
// No grants, exposed write RPC, service-role JWT or client-supplied actor identity.
export function createSignedDocumentDatabase(sql,claims,workspace,{ownerType="library_client",revision=null}={}){
 if(!uuid.test(claims?.sub??"")||!uuid.test(claims?.session_id??"")||claims.role!=="authenticated"||!uuid.test(workspace))throw new DocumentError("Invalid signed scope",401);
 const identity=JSON.stringify({sub:claims.sub,session_id:claims.session_id,role:"authenticated"});
 async function transaction(run,repeatable=false){
  let statementFailed=false;
  try{return await sql.begin(async tx=>{
   try{
    if(repeatable)await tx`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    await tx`SELECT pg_catalog.set_config('request.jwt.claims', ${identity}, true)`;
    const rows=await run(tx);
    if(!rows[0]?.receipt)throw new Error("Missing document receipt");
    return rows[0].receipt;
   }catch(error){statementFailed=true;throw error;}
  });}catch(error){
   // A statement failure before the COMMIT was attempted is definitely rolled back.
   // A connection failure during COMMIT must remain ambiguous.
   if(statementFailed)error.definitelyRolledBack=true;
   throw error;
  }
 }
 if(ownerType==="pre_bid")return {
  scope:(owner,writing)=>transaction(tx=>tx`SELECT project_leads.tender_document_context(${workspace}::uuid,${owner}::uuid,${writing}::boolean,${revision}::integer) AS receipt`),
  commit:p=>transaction(tx=>tx`SELECT project_leads.commit_tender_document(${workspace}::uuid,${p.owner}::uuid,${p.expectedVersion}::integer,${p.filename}::text,${p.mimeType}::text,${p.sizeBytes}::bigint,${p.checksum}::text,${p.storageKey}::text,${p.extracted??null}::text) AS receipt`),
  object:(owner,attachment,preview)=>transaction(tx=>tx`SELECT project_leads.tender_document_object(${workspace}::uuid,${owner}::uuid,${attachment}::uuid,${preview}::boolean) AS receipt`)
 };
 if(ownerType==="quote")return {
  object:(owner,format)=>transaction(tx=>tx`SELECT project_leads.quote_issued_object(${workspace}::uuid,${owner}::uuid,${format}::text) AS receipt`),
  issue:(owner,input,stage)=>transaction(async tx=>{
   const [prepared]=await tx`SELECT project_leads.quote_prepare_issue(${workspace}::uuid,${input.leadId}::uuid,${owner}::uuid,${input.leadVersion}::integer,${input.quoteVersion}::integer,${input.contactId}::uuid) AS receipt`;
   const result=await stage(prepared.receipt);
   return tx`SELECT project_leads.quote_commit_issue(${workspace}::uuid,${input.leadId}::uuid,${owner}::uuid,${input.leadVersion}::integer,${input.quoteVersion}::integer,${input.contactId}::uuid,${tx.json(result.files)}::jsonb,${tx.json(result.delivery)}::jsonb) AS receipt`;
  },true)
 };
 if(ownerType==="rfq")return {
  scope:(owner,writing)=>transaction(tx=>tx`SELECT project_leads.rfq_document_context(${workspace}::uuid,${owner}::uuid,${writing}::boolean) AS receipt`),
  search:(owner,query,limit,cursor)=>transaction(tx=>tx`SELECT project_leads.search_rfq_documents(${workspace}::uuid,${owner}::uuid,${query}::text,${limit}::integer,${cursor?.fileVersion??null}::integer,${cursor?.createdAt??null}::timestamptz,${cursor?.id??null}::uuid) AS receipt`),
  commit:p=>transaction(tx=>tx`SELECT project_leads.commit_rfq_document(${workspace}::uuid,${p.owner}::uuid,${p.category}::text,${p.expectedVersion}::integer,${revision}::integer,${p.filename}::text,${p.mimeType}::text,${p.sizeBytes}::bigint,${p.checksum}::text,${p.storageKey}::text,${p.extracted??null}::text) AS receipt`),
  object:(owner,attachment,preview)=>transaction(tx=>tx`SELECT project_leads.rfq_document_object(${workspace}::uuid,${owner}::uuid,${attachment}::uuid,${preview}::boolean) AS receipt`)
 };
 if(ownerType!=="library_client")throw new DocumentError("Invalid document owner type",400);
 return {
  scope:(owner,writing)=>transaction(tx=>tx`SELECT project_leads.client_document_context(${workspace}::uuid,${owner}::uuid,${writing}::boolean) AS receipt`),
  search:(owner,query,limit,cursor)=>transaction(tx=>tx`SELECT project_leads.search_client_documents(${workspace}::uuid,${owner}::uuid,${query}::text,${limit}::integer,${cursor?.fileVersion??null}::integer,${cursor?.createdAt??null}::timestamptz,${cursor?.id??null}::uuid) AS receipt`),
  commit:p=>transaction(tx=>tx`SELECT project_leads.commit_client_document(${workspace}::uuid,${p.owner}::uuid,${p.category}::text,${p.expectedVersion}::integer,${p.filename}::text,${p.mimeType}::text,${p.sizeBytes}::bigint,${p.checksum}::text,${p.storageKey}::text,${p.extracted??null}::text) AS receipt`),
  object:(owner,attachment,preview)=>transaction(tx=>tx`SELECT project_leads.client_document_object(${workspace}::uuid,${owner}::uuid,${attachment}::uuid,${preview}::boolean) AS receipt`)
 };
}
