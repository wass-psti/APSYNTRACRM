// No product schema or data: exact local CLI stack + synthetic log probe only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {randomUUID,randomBytes} from 'node:crypto';
import {createRetryLogObserver} from './observer.mjs';
assert.equal(process.env.GITHUB_ACTIONS,'true');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
const local=(v,port)=>{const url=new URL(v);assert.ok(['127.0.0.1','localhost'].includes(url.hostname));assert.equal(url.port,port);return url;};
const api=local(status.API_URL,'54321').origin,dbUrl=local(status.DB_URL,'55432').toString();
const {Client}=createRequire(resolve(process.env.BOARD_IMPORT_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});
const sql=(q,v)=>db.query(q,v);const rpcName='wm_bimp_log_preflight_v1',message='BIMP exact preflight PT409';
const anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;assert.ok(anon&&service);
let observer=null,created=false,original=null,restoreError=null,syntheticUser=null;
await db.connect();
try{
 // Create and remove only a synthetic function on the empty local stack. No
 // role grant/ACL or actual Board/Files migration. Verify default signed API.
 await sql(`create function public.wm_bimp_log_preflight_v1(p_kind text) returns jsonb language plpgsql as $f$
 begin
 if p_kind='busy' then raise exception 'BIMP exact preflight PT409' using errcode='PT409'; end if;
 return jsonb_build_object('ready',true,'role',current_user,'user',auth.uid(),'log_statement',current_setting('log_statement'),
  'log_error_verbosity', current_setting('log_error_verbosity'),'log_min_error_statement',current_setting('log_min_error_statement'),
  'log_parameter_max_length_on_error',current_setting('log_parameter_max_length_on_error'));
 end $f$`);
 created=true;await sql("notify pgrst,'reload schema'");
 const callAuth=async(path,key,token,method,body)=>{
  const result=await fetch(api+path,{method,redirect:'error',signal:AbortSignal.timeout(8000),headers:{apikey:key,authorization:'Bearer '+token,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:result.status,body:await result.json().catch(()=>null)};
 };
 const email='bimp-log-preflight-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('base64url');
 const user=await callAuth('/auth/v1/admin/users',service,service,'POST',{email,password,email_confirm:true});
 assert.ok([200,201].includes(user.status),'Synthetic local auth user creation failed');syntheticUser=user.body.id;assert.match(syntheticUser,/^[0-9a-f-]{36}$/);
 const signed=await callAuth('/auth/v1/token?grant_type=password',anon,anon,'POST',{email,password});
 assert.equal(signed.status,200,'Synthetic local GoTrue login failed');assert.ok(signed.body.access_token);
 const auth=signed.body.access_token;assert.equal((await callAuth('/auth/v1/user',anon,auth,'GET')).body.id,syntheticUser);
 const call=async p_kind=>callAuth('/rest/v1/rpc/'+rpcName,anon,auth,'POST',{p_kind});
 const effective=body=>{assert.equal(body.ready,true);assert.equal(body.role,'authenticated');assert.equal(body.user,syntheticUser);return {logStatement:body.log_statement,errorVerbosity:body.log_error_verbosity,minErrorStatement:body.log_min_error_statement,bindOnError:body.log_parameter_max_length_on_error};};
 let ready=null;
 for(let i=0;i<20;i++){const r=await call('ready');if(r.status===200){ready=effective(r.body);break;}assert.ok([404,400].includes(r.status),'Synthetic local RPC readiness denied');await new Promise(r=>setTimeout(r,200));}
 assert.ok(ready,'Synthetic local RPC not ready');
 console.log('DISPOSABLE_AUTHENTICATED_DEFAULT_LOG_SETTINGS',JSON.stringify(ready));
 observer=await createRetryLogObserver(sql);
 const configured=await call('ready');assert.equal(configured.status,200);const running=effective(configured.body);
 assert.equal(running.errorVerbosity,'verbose');assert.equal(running.minErrorStatement,'error');assert.equal(running.bindOnError,'0');
 console.log('DISPOSABLE_AUTHENTICATED_ACTIVE_LOG_SETTINGS',JSON.stringify(running));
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
 console.log('DISPOSABLE_ACTUAL_POSTGREST_LOG_GATE_PASS',JSON.stringify({httpRequests:1,accessLogs,authenticated:true,...evidence}));
}catch(e){original=e;}
finally{
 if(observer)try{await observer.restore();}catch(e){restoreError=e;}
 if(created)try{await sql('drop function public.wm_bimp_log_preflight_v1(text)');await sql("notify pgrst,'reload schema'");}catch(e){restoreError=restoreError?new AggregateError([restoreError,e],'disposable cleanup failed'):e;}
 if(syntheticUser)try{const r=await fetch(api+'/auth/v1/admin/users/'+syntheticUser,{method:'DELETE',redirect:'error',signal:AbortSignal.timeout(8000),headers:{apikey:service,authorization:'Bearer '+service}});assert.ok([200,204].includes(r.status),'Synthetic user cleanup failed');}catch(e){restoreError=restoreError?new AggregateError([restoreError,e],'disposable cleanup failed'):e;}
 await db.end();
}
if(original&&restoreError)throw new AggregateError([original,restoreError],'Preflight failed AND cleanup failed');
if(original)throw original;
if(restoreError)throw restoreError;
console.log('DISPOSABLE_ONLY_RETRY_OBSERVER_CERTIFIED');
