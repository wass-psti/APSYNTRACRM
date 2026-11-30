/** CP-CRM-CF-03 — read-only production CORS compatibility acceptance.
 * Uses OPTIONS and the public Paseo health endpoint only. No bearer tokens,
 * database writes, invitation delivery, account changes or provider calls.
 */
import assert from 'node:assert/strict';

const WORKER_ORIGIN='https://apsyntracrm.watchdog-521.workers.dev';
const WORK_MANAGEMENT_ORIGIN='https://wass-psti.github.io';
const FUNCTIONS='https://jtlusodorfnyzgyuewkz.supabase.co/functions/v1';
const probes=[
 {name:'APSYNTRA native Issues',path:'apsyntra-native-issues',method:'POST',headers:'authorization,apikey,content-type',origins:[WORKER_ORIGIN]},
 {name:'APSYNTRA B3 signed read',path:'apsyntra-ws02d-b3-read',method:'GET',headers:'authorization,apikey',origins:[WORKER_ORIGIN]},
 {name:'Paseo guest API',path:'pdl-guest-api/v1/health',method:'GET',headers:'authorization,content-type,idempotency-key,apikey',origins:[WORKER_ORIGIN]},
 {name:'Workspace invite transport',path:'ws02d-invite',method:'POST',headers:'authorization,apikey,content-type',origins:[WORKER_ORIGIN,WORK_MANAGEMENT_ORIGIN]},
 {name:'Workspace invitation acceptance',path:'ws02d-accept',method:'POST',headers:'authorization,apikey,content-type',origins:[WORKER_ORIGIN,WORK_MANAGEMENT_ORIGIN]},
 {name:'Workspace invitation management',path:'ws02d-manage',method:'POST',headers:'authorization,apikey,content-type',origins:[WORKER_ORIGIN,WORK_MANAGEMENT_ORIGIN]},
];
async function preflight(probe,origin){
 const response=await fetch(FUNCTIONS+'/'+probe.path,{
  method:'OPTIONS',cache:'no-store',redirect:'error',
  headers:{
   Origin:origin,
   'Access-Control-Request-Method':probe.method,
   'Access-Control-Request-Headers':probe.headers
  },
  signal:AbortSignal.timeout(12000)
 });
 assert.ok([200,204].includes(response.status),probe.name+' preflight HTTP '+response.status);
 assert.equal(response.headers.get('access-control-allow-origin'),origin,
  probe.name+' did not echo the exact approved origin');
 const methods=(response.headers.get('access-control-allow-methods')||'')
  .split(',').map(value=>value.trim().toUpperCase());
 assert.ok(methods.includes(probe.method),probe.name+' does not allow '+probe.method);
 const headers=(response.headers.get('access-control-allow-headers')||'')
  .split(',').map(value=>value.trim().toLowerCase());
 for(const header of probe.headers.split(','))
  assert.ok(headers.includes(header),probe.name+' does not allow '+header);
 console.log('PASS '+probe.name+' '+origin+' ('+response.status+')');
}
for(const probe of probes){
 for(const origin of probe.origins)await preflight(probe,origin);
}
const health=await fetch(FUNCTIONS+'/pdl-guest-api/v1/health',{
 headers:{Origin:WORKER_ORIGIN},cache:'no-store',redirect:'error',
 signal:AbortSignal.timeout(12000)
});
assert.equal(health.status,200,'Paseo public health endpoint');
assert.equal(health.headers.get('access-control-allow-origin'),WORKER_ORIGIN);
const body=await health.json();
assert.equal(body.service,'pdl-guest-api');
console.log('PASS Paseo public health response and Cloudflare CORS');
console.log('PASS CP-CRM-CF-03 read-only Edge CORS acceptance; Work Management Pages compatibility preserved');
