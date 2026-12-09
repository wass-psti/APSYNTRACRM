import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {spawnSync} from "node:child_process";
import {createServer} from "vite";
import {chromium} from "playwright";
const [authPort,restPort,db]=process.argv.slice(2);
assert.equal(process.env.CI,"true");
assert.match(db,/^pl-boq-\d+-pg$/);
assert.match(authPort,/^\d+$/);assert.match(restPort,/^\d+$/);
const authUrl="http://127.0.0.1:"+authPort,restUrl="http://127.0.0.1:"+restPort;
const workspace="00000000-0000-4000-8000-000000000001",leadId="87000000-0000-4000-8000-000000000002",emptyId="87000000-0000-4000-8000-000000000003";
function psql(query){
 const result=spawnSync("docker",["exec","-i",db,"psql","-X","-qAt","-U","postgres","-v","ON_ERROR_STOP=1"],{input:query,encoding:"utf8"});
 assert.equal(result.status,0,result.stderr);return result.stdout.trim();
}
async function ready(url){
 for(let i=0;i<60;i++){
  try{if((await fetch(url,{signal:AbortSignal.timeout(1000)})).ok)return;}catch{}
  await new Promise(resolve=>setTimeout(resolve,500));
 }
 throw Error("Disposable endpoint unavailable: "+url);
}
async function auth(path,body){
 const r=await fetch(authUrl+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 assert.equal(r.status,200,"GoTrue "+path+" failed");
 return r.json();
}
async function signIn(index){
 const email="boq-"+randomBytes(8).toString("hex")+"@example.test",password=randomBytes(24).toString("base64url")+"Aa1!";
 await auth("/signup",{email,password});
 const login=await auth("/token?grant_type=password",{email,password});
 const userId=login.user.id,token=login.access_token;
 assert.match(userId,/^[0-9a-f-]{36}$/);assert.ok(token);
 const projectUserId="20000000-0000-4000-8000-"+String(index).padStart(12,"0");
 psql("BEGIN; INSERT INTO public.profiles(id,status) VALUES ('"+userId+"','active'); INSERT INTO public.workspace_members VALUES ('"+workspace+"','"+userId+"',true); INSERT INTO project_leads.crm_membership VALUES ('"+workspace+"','"+userId+"','"+projectUserId+"',true); COMMIT;");
 return {restUrl,token,userId};
}
async function rpc(account,name,args){
 const response=await fetch(restUrl+"/rpc/"+name,{method:"POST",headers:{"content-type":"application/json",...(account?{authorization:"Bearer "+account.token}:{})},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 return {status:response.status,data:await response.json()};
}
const server=await createServer({configFile:false,logLevel:"error",server:{host:"127.0.0.1",port:0}});
let browser;
try{
 await ready(authUrl+"/health");
 // PostgREST's schema cache is observable through the OpenAPI endpoint.
 await ready(restUrl+"/");
 await server.listen();const url="http://127.0.0.1:"+server.httpServer.address().port+"/frontend/tests/fixtures/project-leads-boq-signed.html";
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const errors=[];
 const fingerprintSql="select md5(coalesce(string_agg(to_jsonb(b)::text,'|' order by id),'')) from project_leads.boq_lines b";
 const before=psql(fingerprintSql);
 const historyBefore=psql("select md5(coalesce(string_agg(to_jsonb(a)::text,'|' order by id),'')) from project_leads.audit_logs a");
 const roles=["admin","sales_estimator","engineer","viewer"];
 const accounts=[];
 for(const [i,role] of roles.entries()){
  const account=await signIn(i+1);accounts.push(account);
  const commercial=i<2,params={p_workspace_id:workspace,p_lead_id:leadId,p_limit:2,p_offset:0};
  const result=await rpc(account,"project_leads_boq_v1",params);
  assert.equal(result.status,200);assert.equal(result.data.actor.role,role);
  assert.equal(result.data.crmUserId,account.userId);
  assert.equal(result.data.lineCount,5);assert.equal(result.data.lines.length,2);
  assert.equal(result.data.totals.sellingTotal,"1026.00");
  assert.equal(Object.hasOwn(result.data.totals,"costTotal"),commercial);
  assert.equal(Object.hasOwn(result.data.lines[0],"buyingPrice"),commercial);
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(url);await page.waitForFunction(()=>window.plBoqFixtureReady===true);
  assert.equal(await page.evaluate(a=>window.plBoqFixture.open(a),account),true);
  await page.getByRole("button",{name:"BOQ populated",exact:true}).click();
  const drawer=page.getByRole("dialog");
  await drawer.getByRole("button",{name:"BOQ",exact:true}).click();
  const boq=drawer.getByRole("region",{name:"BOQ workspace"});
  await boq.getByText("Selling total: 1026.00 PHP",{exact:true}).waitFor();
  assert.equal(await boq.getByRole("columnheader",{name:"Buying price",exact:true}).count(),commercial?1:0);
  await boq.getByRole("button",{name:"Revision history",exact:true}).click();
  await boq.getByRole("button",{name:"View BOQ revision 1",exact:true}).click();
  await boq.getByText("Selling total: 240.00 PHP",{exact:true}).waitFor();
  await boq.getByText("Previous local",{exact:true}).waitFor();
  assert.equal(await boq.getByRole("columnheader",{name:"Buying price",exact:true}).count(),commercial?1:0);
  await boq.getByRole("button",{name:"Refresh BOQ",exact:true}).click();
  await boq.getByText("Selling total: 1026.00 PHP",{exact:true}).waitFor();
  for(const width of [390,768,1440]){
   await page.setViewportSize({width,height:844});
   assert.equal(await drawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"BOQ overflow "+role+" "+width);
  }
  await drawer.getByRole("button",{name:"Close lead drawer",exact:true}).click();
  await page.getByRole("button",{name:"BOQ empty",exact:true}).click();
  await drawer.getByRole("button",{name:"BOQ",exact:true}).click();
  await boq.getByText("No BOQ lines recorded.",{exact:true}).waitFor();
  await boq.getByRole("button",{name:"Revision history",exact:true}).click();
  await boq.getByText("No BOQ revisions recorded.",{exact:true}).waitFor();
  await page.close();
  console.log("PROJECT_LEADS_BOQ_SIGNED_BROWSER_ROLE_PASS",role);
 }
 const params={p_workspace_id:workspace,p_lead_id:leadId};
 const anon=await rpc(null,"project_leads_boq_v1",params);
 assert.ok([401,403,404].includes(anon.status),"Anonymous BOQ unexpectedly available");
 const foreign=await rpc(accounts[0],"project_leads_boq_history_v1",{p_workspace_id:workspace,p_lead_id:emptyId,p_revision_id:"87000000-0000-4000-8000-000000000004"});
 assert.equal(foreign.status,404);
 const account=accounts[0];
 psql("DELETE FROM auth.sessions WHERE user_id='"+account.userId+"';");
 const revoked=await rpc(account,"project_leads_boq_v1",params);
 assert.ok([401,403].includes(revoked.status),"Revoked session unexpectedly available: "+revoked.status);
 assert.equal(psql(fingerprintSql),before);assert.equal(psql("select md5(coalesce(string_agg(to_jsonb(a)::text,\'|\' order by id),\'\')) from project_leads.audit_logs a"),historyBefore);
 assert.deepEqual(errors,[]);
 console.log("PROJECT_LEADS_BOQ_GOTRUE_POSTGREST_CHROMIUM_PASS");
}finally{await browser?.close();await server.close();}
