import postgres from "npm:postgres@3.4.7";
import pdfMake from "npm:pdfmake@0.3.14/build/pdfmake.js";
import fonts from "npm:pdfmake@0.3.14/build/vfs_fonts.js";
import {createOriginalQuoteRenderer} from "../../../frontend/apps/ProjectLeads/quote-original-renderer.js";
import {createQuotationHandler} from "./handler.js";
import {createQuotationStorage} from "./storage.js";
import {createQuotationRuntimeAdapter} from "./runtime-adapter.js";
import {QuotationIssueError} from "../_shared/project-leads-quotation-issue.js";

// Candidate only: do not deploy before the private SQL contract is qualified.
const url=Deno.env.get("SUPABASE_URL")!;
const anon=Deno.env.get("SUPABASE_ANON_KEY")!;
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const dbUrl=Deno.env.get("SUPABASE_DB_URL")!;
if(!url||!anon||!service||!dbUrl)throw Error("Quotation runtime configuration unavailable.");
const databaseUrl=new URL(dbUrl);
const local=/^http:\/\/(?:127\.0\.0\.1|localhost|kong|supabase_kong_)/.test(url);
if(local&&databaseUrl.hostname.startsWith("supabase_db_"))databaseUrl.hostname="db";
const db=postgres(databaseUrl.toString(),{max:1,prepare:false,connect_timeout:10,idle_timeout:20});
pdfMake.addVirtualFileSystem(fonts);
const render=createOriginalQuoteRenderer(pdfMake);
type Claims={sub:string;role:"authenticated";session_id:string;exp:number};
type Scope={workspaceId:string;leadId:string;quoteId:string};
const uuid=(value:unknown):value is string=>typeof value==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
async function authenticate(header:string|null):Promise<Claims>{
 if(!header?.startsWith("Bearer "))throw new QuotationIssueError("Active signed session required.",401);
 const token=header.slice(7);
 const response=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:"Bearer "+token},signal:AbortSignal.timeout(10000),redirect:"error"});
 if(!response.ok)throw new QuotationIssueError("Active signed session required.",401);
 const user=await response.json();
 let claims;
 try{const part=token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");claims=JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,"=")));}catch{throw new QuotationIssueError("Invalid signed session.",401);}
 if(!uuid(claims.sub)||claims.sub!==user.id||claims.role!=="authenticated"||!uuid(claims.session_id)||!Number.isSafeInteger(claims.exp)||claims.exp<=Date.now()/1000)
  throw new QuotationIssueError("Invalid signed session.",401);
 return {sub:claims.sub,role:"authenticated",session_id:claims.session_id,exp:claims.exp};
}
async function signedTransaction<T>(claims:Claims,action:(tx:postgres.TransactionSql)=>Promise<T>):Promise<T>{
 if(claims.exp<=Date.now()/1000)throw new QuotationIssueError("Signed session expired.",401);
 return await db.begin(async tx=>{
  // Same verified signed transaction context as native procurement.
  // Private database functions must enforce existing session and role checks.
  await tx`select set_config('request.jwt.claims',${JSON.stringify(claims)},true),set_config('request.jwt.claim.sub',${claims.sub},true),set_config('request.jwt.claim.role','authenticated',true)`;
  return await action(tx);
 }) as T;
}
function authorizedFetch(target:string,options:RequestInit){
 const headers=new Headers(options.headers);headers.set("apikey",service);headers.set("Authorization","Bearer "+service);
 return fetch(target,{...options,headers,redirect:"error"});
}
const adapterFor=(claims:Claims,scope:Scope)=>createQuotationRuntimeAdapter({
 claims,scope,signedTransaction,render,storage:createQuotationStorage({baseUrl:url,authorizedFetch,workspaceId:scope.workspaceId,quoteId:scope.quoteId})
});
Deno.serve(createQuotationHandler({authenticate,adapterFor,local}));
