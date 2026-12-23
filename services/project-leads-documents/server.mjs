// Start only on an approved private host with a persistent journal volume.
// This file is not part of the existing Cloudflare deployment.
import {createPrivateDocumentRuntime} from "./runtime.mjs";
import {createDocumentJournal} from "./journal.mjs";
import {createDocumentListener} from "./listener.mjs";
import {execFileSync} from "node:child_process";
const env=process.env;
for(const name of ["DOCUMENT_DATABASE_URL","DOCUMENT_AUTH_URL","DOCUMENT_PUBLISHABLE_KEY","DOCUMENT_JOURNAL_DIR","S3_ENDPOINT","S3_PUBLIC_ENDPOINT","S3_BUCKET","S3_ACCESS_KEY_ID","S3_SECRET_ACCESS_KEY","CLAMD_HOST"]){
 if(!env[name])throw Error("Required private configuration missing: "+name);
}
for(const name of ["S3_ENDPOINT","S3_PUBLIC_ENDPOINT","DOCUMENT_AUTH_URL"]){
 const value=new URL(env[name]);
 if(value.protocol!=="https:"||value.username||value.password||value.hash||value.search)throw Error("HTTPS endpoint configuration required: "+name);
}
const db=new URL(env.DOCUMENT_DATABASE_URL);
if(!["postgres:","postgresql:"].includes(db.protocol)||!db.hostname||!db.username||!db.password)throw Error("Private database configuration invalid.");
const port=Number(env.DOCUMENT_PORT||"8788");
if(!Number.isInteger(port)||port<1||port>65535)throw Error("Invalid listener port.");
execFileSync(env.PDFTOTEXT_PATH||"pdftotext",["-v"],{stdio:"ignore",timeout:5000});
const journal=await createDocumentJournal(env.DOCUMENT_JOURNAL_DIR);
const runtime=createPrivateDocumentRuntime({databaseUrl:env.DOCUMENT_DATABASE_URL,authUrl:env.DOCUMENT_AUTH_URL,publishableKey:env.DOCUMENT_PUBLISHABLE_KEY,journal});
const listener=createDocumentListener(runtime.handle);
listener.listen(port,"127.0.0.1",()=>console.log("Private document listener ready on loopback."));
// Disabled until the private host and exact migration are explicitly activated.
let dueTimer=null,dueRun=null;
if(env.DOCUMENT_QUOTE_SCHEDULER_ENABLED==="true"){
 const processDue=()=>{if(!dueRun)dueRun=runtime.runQuoteDue().catch(()=>console.error("Quotation due processing failed; next interval will retry.")).finally(()=>{dueRun=null;});};
 dueTimer=setInterval(processDue,60000);dueTimer.unref();processDue();
}
let stopping=false;
async function stop(){
 if(stopping)return;stopping=true;
 if(dueTimer)clearInterval(dueTimer);
 await dueRun;
 await new Promise(resolve=>listener.close(resolve));
 await runtime.close();
}
process.once("SIGTERM",()=>void stop());
process.once("SIGINT",()=>void stop());
