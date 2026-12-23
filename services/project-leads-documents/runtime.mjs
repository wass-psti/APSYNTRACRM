import postgres from "postgres";
import {createSessionVerifier,createSignedDocumentDatabase} from "./signed-session.mjs";
import {createDocumentRequestHandler} from "./http-handler.mjs";
import {PhotoScanner} from "./scanner.mts";
import {SitePhotoStorage} from "./storage.mts";
import {extractDocumentText} from "./document-text.mts";
import {createDisposableQuoteDelivery} from "./quote-gateway.mjs";

// Explicit runtime configuration only. No listener, deployment or production credentials in source.
export function createPrivateDocumentRuntime({databaseUrl,authUrl,publishableKey,reconcile,journal=null}){
 if(!databaseUrl||(!journal&&typeof reconcile!=="function"))throw Error("Private database and durable reconciliation binding required.");
 const sql=postgres(databaseUrl,{prepare:false,max:2,idle_timeout:3,connect_timeout:5});
 const handle=createDocumentRequestHandler({
  verifySession:createSessionVerifier({authUrl,publishableKey}),
  databaseFor:(claims,workspace,scope)=>createSignedDocumentDatabase(sql,claims,workspace,scope),
  scanner:new PhotoScanner(),storage:new SitePhotoStorage(),extractText:extractDocumentText,reconcile,journal,quoteDelivery:createDisposableQuoteDelivery(databaseUrl)
 });
 // Private scheduler entry point; never exposed through the signed HTTP handler.
 async function runQuoteDue(at=new Date()){
  const [row]=await sql`SELECT project_leads.quote_run_due(${at.toISOString()}::timestamptz) AS receipt`;
  if(!row?.receipt)throw Error("Quotation schedule result unavailable.");
  return row.receipt;
 }
 return {handle,runQuoteDue,close:()=>sql.end({timeout:5})};
}
