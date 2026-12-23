import postgres from "npm:postgres@3.4.7";
import pdfMake from "npm:pdfmake@0.3.14/build/pdfmake.js";
import fonts from "npm:pdfmake@0.3.14/build/vfs_fonts.js";
import {zipSync,strToU8} from "npm:fflate@0.8.3";
import {createOfficialRenderer} from "./renderer.js";
import {createProcurementHandler} from "./handler.js";
import {ProcurementError} from "./issue.js";

const url=Deno.env.get("SUPABASE_URL")!;
const anon=Deno.env.get("SUPABASE_ANON_KEY")!;
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const dbUrl=Deno.env.get("SUPABASE_DB_URL")!;
if(!url||!anon||!service||!dbUrl)throw Error("Procurement runtime configuration unavailable.");
// The disposable CLI uses underscore-bearing container names that Deno's
// Postgres.js resolver may reject. Use its documented network alias locally.
const databaseUrl=new URL(dbUrl);
const local=/^http:\/\/(?:127\.0\.0\.1|localhost|kong|supabase_kong_)/.test(url);
if(local&&databaseUrl.hostname.startsWith("supabase_db_"))databaseUrl.hostname="db";
const db=postgres(databaseUrl.toString(),{max:1,prepare:false,connect_timeout:10,idle_timeout:20});
pdfMake.addVirtualFileSystem(fonts);
const render=createOfficialRenderer({pdfMake,zipSync,strToU8});
type Claims={sub:string;role:"authenticated";session_id:string;exp:number};
type Input={workspaceId:string;leadId:string;expectedVersion:number;confirmed:boolean};
const uuid=(value:unknown):value is string=>typeof value==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
async function authenticate(header:string|null):Promise<Claims>{
 if(!header?.startsWith("Bearer "))throw new ProcurementError("Active signed session required.",401);
 const token=header.slice(7);
 const response=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:"Bearer "+token},signal:AbortSignal.timeout(10000),redirect:"error"});
 if(!response.ok)throw new ProcurementError("Active signed session required.",401);
 const user=await response.json();
 let claims;
 try{const part=token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");claims=JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,"=")));}catch{throw new ProcurementError("Invalid signed session.",401);}
 if(!uuid(claims.sub)||claims.sub!==user.id||claims.role!=="authenticated"||!uuid(claims.session_id)||!Number.isSafeInteger(claims.exp)||claims.exp<=Date.now()/1000)throw new ProcurementError("Invalid signed session.",401);
 return {sub:claims.sub,role:"authenticated",session_id:claims.session_id,exp:claims.exp};
}
async function signedTransaction<T>(claims:Claims,action:(tx:postgres.TransactionSql)=>Promise<T>):Promise<T>{
 if(claims.exp<=Date.now()/1000)throw new ProcurementError("Signed session expired.",401);
 return await db.begin(async tx=>{
  // Never take identity from request JSON. GoTrue has already verified the JWT.
  await tx`select set_config('request.jwt.claims',${JSON.stringify(claims)},true),set_config('request.jwt.claim.sub',${claims.sub},true),set_config('request.jwt.claim.role','authenticated',true)`;
  return await action(tx);
 }) as T;
}
const bucket="project-leads-lead-documents";
async function storage(path:string,method:"GET"|"POST",bytes?:Uint8Array,mime?:string){
 const valid=/^(native_library_lead|native_procurement)\/[0-9a-f-]+\/[0-9a-f-]+\/[0-9a-f-]+(?:\/[0-9a-f-]+|\.(?:pdf|xlsx))$/.test(path);
 if(!valid)throw new ProcurementError("Invalid stored object path.",409);
 const prefix=method==="GET"?"/storage/v1/object/authenticated/":"/storage/v1/object/";
 const response=await fetch(url+prefix+bucket+"/"+path,{method,headers:{apikey:service,Authorization:"Bearer "+service,...(method==="POST"?{"Content-Type":mime!,"x-upsert":"false"}:{})},...(bytes?{body:new Blob([bytes.slice().buffer],{type:mime})}:{}),redirect:"error",signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new ProcurementError("Native Storage transfer failed.",409);
 if(method==="POST"){await response.body?.cancel();return new Uint8Array();}
 const reader=response.body?.getReader();if(!reader)throw new ProcurementError("Stored file unavailable.",409);
 const parts:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>5*1024*1024)throw new ProcurementError("Stored file exceeds supported size.",409);parts.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 const result=new Uint8Array(size);let offset=0;for(const part of parts){result.set(part,offset);offset+=part.length;}return result;
}
const adapterFor=(claims:Claims)=>({
 loadSource:(input:Input)=>signedTransaction(claims,async tx=>(await tx`select project_leads.native_procurement_prepare(${input.workspaceId}::uuid,${input.leadId}::uuid,${input.expectedVersion}::integer) as result`)[0].result),
 readPO:(po:{objectPath:string})=>storage(po.objectPath,"GET"),
 render,
 writeArtifact:(path:string,bytes:Uint8Array,mime:string)=>storage(path,"POST",bytes,mime),
 readArtifact:(path:string)=>storage(path,"GET"),
 register:(input:Input,receipt:Record<string,unknown>)=>signedTransaction(claims,async tx=>(await tx`select project_leads.native_procurement_register(${input.workspaceId}::uuid,${input.leadId}::uuid,${input.expectedVersion}::integer,${tx.json(receipt as postgres.JSONValue)}::jsonb) as result`)[0].result),
 download:(input:{workspaceId:string;leadId:string;format:string})=>signedTransaction(claims,async tx=>(await tx`select project_leads.native_procurement_download(${input.workspaceId}::uuid,${input.leadId}::uuid,${input.format}::text) as result`)[0].result)
});
Deno.serve(createProcurementHandler({authenticate,adapterFor,local}));
