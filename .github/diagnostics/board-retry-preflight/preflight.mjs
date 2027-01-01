// No product schema or data: exact local CLI stack + synthetic log probe only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRetryLogObserver} from './observer.mjs';
assert.equal(process.env.GITHUB_ACTIONS,'true');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
const local=(v,port)=>{const url=new URL(v);assert.ok(['127.0.0.1','localhost'].includes(url.hostname));assert.equal(url.port,port);return url;};
const api=local(status.API_URL,'54321').origin,dbUrl=local(status.DB_URL,'55432').toString();
const {Client}=createRequire(resolve(process.env.BOARD_IMPORT_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});
const sql=(q,v)=>db.query(q,v);const rpcName='wm_bimp_log_preflight_v1',message='BIMP exact preflight PT409';
const auth=status.ANON_KEY;assert.ok(auth);
let observer=null,created=false,original=null,restoreError=null;
await db.connect();
try{
 // Create and remove only a synthetic function on the empty local stack. No
 // role grant/ACL or actual Board/Files migration. Verify default signed API.
 await sql(`create function public.wm_bimp_log_preflight_v1(p_kind text) returns jsonb language plpgsql as $f$
 begin
 if p_kind='busy' then raise exception 'BIMP exact preflight PT409' using errcode='PT409'; end if;
 return jsonb_build_object('ready',true);
 end $f$`);
 created=true;await sql("notify pgrst,'reload schema'");
 const call=async p_kind=>{
  const response=await fetch(api+'/rest/v1/rpc/'+rpcName,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{apikey:auth,authorization:'Bearer '+auth,'content-type':'application/json'},body:JSON.stringify({p_kind})});
  return {status:response.status,body:await response.json().catch(()=>null)};
 };
 let ready=false;
 for(let i=0;i<20;i++){const r=await call('ready');if(r.status===200){assert.deepEqual(r.body,{ready:true});ready=true;break;}assert.ok([404,400].includes(r.status),'Synthetic local RPC readiness denied');await new Promise(r=>setTimeout(r,200));}
 assert.ok(ready,'Synthetic local RPC not ready');
 observer=await createRetryLogObserver(sql);
 // Prove verbose logger distinguishes real SQLSTATEs on disposable backend.
 for(const code of ['40001','40P01']){
  const marker='BIMP_RETRY_SENTINEL_'+randomUUID().replaceAll('-',''),w=await observer.start();
  try{await sql(`DO $b$ BEGIN RAISE EXCEPTION '${marker}' using errcode='${code}'; END $b$`);assert.fail('Expected deliberate retryable sentinel');}catch(e){assert.equal(e.code,code);}
  const rows=await observer.finish(w);
  const errors=rows.filter(r=>r.severity==='ERROR');
  assert.equal(errors.length,1);assert.equal(errors[0].code,code);assert.equal(errors[0].message.split('\n')[0].trim(),marker);
 }
 console.log('DISPOSABLE_REAL_RETRY_SQLSTATE_SENTINELS_PASS codes=40001,40P01');
 // One actual HTTP call through the real PostgREST route, signed with
 // generated local anon JWT. No fabricated response or RPC wrapper.
 const w=await observer.start(),since=new Date().toISOString();
 const response=await call('busy');
 assert.equal(response.status,409);assert.equal(response.body.code,'PT409');assert.equal(response.body.message,message);
 await new Promise(r=>setTimeout(r,1200));
 const evidence=observer.assertConflictLog(await observer.finish(w),{rpcName,message});
 const accessLogs=observer.restCount(since,rpcName);
 console.log('DISPOSABLE_ACTUAL_POSTGREST_LOG_GATE_PASS',JSON.stringify({httpRequests:1,accessLogs,...evidence}));
}catch(e){original=e;}
finally{
 if(observer)try{await observer.restore();}catch(e){restoreError=e;}
 if(created)try{await sql('drop function public.wm_bimp_log_preflight_v1(text)');await sql("notify pgrst,'reload schema'");}catch(e){restoreError=restoreError?new AggregateError([restoreError,e],'disposable cleanup failed'):e;}
 await db.end();
}
if(original&&restoreError)throw new AggregateError([original,restoreError],'Preflight failed AND cleanup failed');
if(original)throw original;
if(restoreError)throw restoreError;
console.log('DISPOSABLE_ONLY_RETRY_OBSERVER_CERTIFIED');
