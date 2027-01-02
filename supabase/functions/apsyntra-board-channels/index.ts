/** Scheduled worker, authenticates short-lived single-use challenge in SQL. */
import {createBoardChannelWorker} from './handler.mjs';
const env=(key:string)=>Deno.env.get(key)||'';
function singleKey(raw:string):string {
 try {const values=Object.values(JSON.parse(raw)).filter((v):v is string=>typeof v==='string'&&Boolean(v.trim()));return values.length===1?values[0]:'';}catch{return '';}
}
const base=env('SUPABASE_URL').replace(/\/$/,'');
const secret=env('WM_SUPABASE_SECRET_KEY')||env('SUPABASE_SERVICE_ROLE_KEY')||singleKey(env('SUPABASE_SECRET_KEYS'));
if(!base||!secret)throw Error('Board channels worker server configuration unavailable');
const rpc=async(name:string,args:Record<string,unknown>)=>{
 const res=await fetch(base+'/rest/v1/rpc/apsyntra_board_channel_worker_'+name+'_v1',{method:'POST',redirect:'error',
  headers:{apikey:secret,...(secret.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+secret}),'Content-Type':'application/json'},
  body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error('Board channels worker RPC denied');
 return res.json();
};
Deno.serve(createBoardChannelWorker({rpc}));
