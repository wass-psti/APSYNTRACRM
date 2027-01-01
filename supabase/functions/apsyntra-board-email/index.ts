/** Scheduled only: exchanges a single-use scheduler challenge for a private session.
 * Edge gateway JWT verification is disabled because this is not a user endpoint.
 * All claims and receipts are service-role RPCs with their own token checks. */
import nodemailer from 'npm:nodemailer@10.6.0';
import {validWorkspaceSmtpConfig,verifyWorkspaceSmtp,sendWorkspaceSmtp} from '../_shared/ws02d-smtp.mjs';
import {createBoardEmailWorker,createResendBoardTransport} from './handler.mjs';
const env=(key:string)=>Deno.env.get(key)||'';
function singleKey(raw:string):string {
 try {const values=Object.values(JSON.parse(raw)).filter((v):v is string=>typeof v==='string'&&Boolean(v.trim()));return values.length===1?values[0]:'';}catch{return '';}
}
const base=env('SUPABASE_URL').replace(/\/$/,'');
const secret=env('WM_SUPABASE_SECRET_KEY')||env('SUPABASE_SERVICE_ROLE_KEY')||singleKey(env('SUPABASE_SECRET_KEYS'));
if(!base||!secret)throw Error('Board email worker server configuration unavailable');
const rpc=async(name:string,args:Record<string,unknown>)=>{
 const res=await fetch(base+'/rest/v1/rpc/apsyntra_board_email_worker_'+name+'_v1',{method:'POST',redirect:'error',
  headers:{apikey:secret,...(secret.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+secret}),'Content-Type':'application/json'},
  body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error('Board email worker RPC denied');
 return res.json();
};
const get=(specific:string,existing:string)=>env(specific)||env(existing);
const smtp={
 host:get('APSYNTRA_BOARD_EMAIL_SMTP_HOST','APSYNTRA_INVITE_SMTP_HOST'),
 port:Number(get('APSYNTRA_BOARD_EMAIL_SMTP_PORT','APSYNTRA_INVITE_SMTP_PORT')),
 user:get('APSYNTRA_BOARD_EMAIL_SMTP_USER','APSYNTRA_INVITE_SMTP_USER'),
 password:get('APSYNTRA_BOARD_EMAIL_SMTP_PASSWORD','APSYNTRA_INVITE_SMTP_PASSWORD'),
 from:get('APSYNTRA_BOARD_EMAIL_FROM','APSYNTRA_INVITE_FROM')
};
const resend=createResendBoardTransport({apiKey:get('APSYNTRA_BOARD_EMAIL_RESEND_API_KEY','RESEND_API_KEY'),from:env('APSYNTRA_BOARD_EMAIL_FROM')||env('WS02D_MAIL_SENDER')||env('APSYNTRA_INVITE_FROM')});
const smtpTransport=validWorkspaceSmtpConfig(smtp)&&smtp.port===465?{
 ready:async()=> (await verifyWorkspaceSmtp({config:smtp,createTransport:nodemailer.createTransport})).state==='verified',
 send:async(envelope:Record<string,unknown>)=>(await sendWorkspaceSmtp({config:smtp,envelope,createTransport:nodemailer.createTransport})).state==='submitted'?'submitted':'uncertain'
}:null;
// Hosted Edge Functions block port 587; only implicit TLS 465 is offered here.
const selection=env('APSYNTRA_BOARD_EMAIL_TRANSPORT');
const transport=selection==='smtp'?smtpTransport:selection==='resend'?resend:selection===''?(resend||smtpTransport):null;
Deno.serve(createBoardEmailWorker({rpc,transport}));
