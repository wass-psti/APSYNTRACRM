/** CP-WS-ACCOUNT-INVITE-06 — System Admins create employee accounts from Teams. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAccountInviteHandler,parseInviteRequest,adminHeaders} from '../../supabase/functions/apsyntra-account-invite/handler.js';
import {AccountInviteClient,accountInviteDraft,normalizeAccountInvites} from '../account-invite-client.js';
import {captureAuthReturn,inspectRecoveryToken} from '../auth/account-flows.js';
import {renderAuthMarkup} from '../auth/markup.js';
import {renderAccountInvites,renderTeamsPanel} from '../manage-workspace.js';

const WS='00000000-0000-4000-8000-000000000001',INV='11111111-1111-4111-8111-111111111111',NEW='22222222-2222-4222-8222-222222222222',ME='33333333-3333-4333-8333-333333333333';
const SECRET='sb_secret_server_only_value';
const env={supabaseUrl:'https://p.supabase.co',publishableKey:'sb_publishable_x',serverSecretKey:SECRET,allowedOrigins:'https://app.example',redirectTo:'https://app.example/?auth_action=invite'};
const invite={id:INV,workspaceId:WS,email:'new@x.ph',displayName:'New Person',department:'Information Technology',jobTitle:'Developer',workspaceRole:'member',userId:null,status:'pending',sendCount:0};
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
function fakeFetch(routes){
 const calls=[];
 const fn=async(url,init={})=>{
  calls.push({url:String(url),method:init.method||'GET',headers:init.headers||{},body:init.body?JSON.parse(init.body):undefined});
  for(const [match,reply] of routes)if(String(url).includes(match)&&(!reply.method||reply.method===(init.method||'GET')))return reply.respond(init);
  return json(404,{});
 };
 fn.calls=calls;return fn;
}
const route=(method,respond)=>({method,respond});
const request=(body,{origin='https://app.example',token='Bearer '+'a'.repeat(40)}={})=>new Request('https://p.supabase.co/functions/v1/apsyntra-account-invite',
 {method:'POST',headers:{'content-type':'application/json',origin,authorization:token},body:JSON.stringify(body)});
const user=route('GET',()=>json(200,{id:ME,email:'sys@x.ph',email_confirmed_at:'2026-01-01'}));

test('invite: SQL prepare with the caller JWT, Auth invite with the server secret, then SQL attach',async()=>{
 const fetch=fakeFetch([
  ['/auth/v1/user',user],
  ['/rest/v1/rpc/apsyntra_account_invite_prepare_v1',route('POST',()=>json(200,{...invite,resend:false}))],
  ['/auth/v1/invite',route('POST',()=>json(200,{id:NEW,email:'new@x.ph'}))],
  ['/rest/v1/rpc/apsyntra_account_invite_attach_v1',route('POST',()=>json(200,{...invite,userId:NEW,sendCount:1}))]]);
 const res=await createAccountInviteHandler({fetch,environment:env})(request({action:'invite',workspaceId:WS,email:' New@X.ph ',displayName:'New Person',department:'Information Technology',jobTitle:'Developer',workspaceRole:'member'}));
 const body=await res.json();
 assert.equal(res.status,200);assert.equal(body.ok,true);assert.equal(body.invite.userId,NEW);
 assert.equal(res.headers.get('access-control-allow-origin'),'https://app.example');
 const [, prep, inv, attach]=fetch.calls;
 assert.equal(prep.headers.Authorization,'Bearer '+'a'.repeat(40));assert.equal(prep.headers.apikey,'sb_publishable_x');
 assert.deepEqual(prep.body,{p_workspace_id:WS,p_email:'new@x.ph',p_display_name:'New Person',p_department:'Information Technology',p_job_title:'Developer',p_workspace_role:'member'});
 assert.equal(inv.headers.apikey,SECRET);assert.equal(inv.headers.Authorization,undefined,'opaque secret keys stay out of Authorization');
 assert.match(inv.url,/redirect_to=https%3A%2F%2Fapp\.example%2F%3Fauth_action%3Dinvite/);
 assert.deepEqual(inv.body,{email:'new@x.ph',data:{display_name:'New Person'}});
 assert.equal(attach.headers.Authorization,'Bearer '+'a'.repeat(40));assert.deepEqual(attach.body,{p_invite_id:INV,p_user_id:NEW});
 assert.ok(!JSON.stringify(body).includes(SECRET));
});

test('refusals: SQL denial, existing account, bad origin, no session, bad body',async()=>{
 const denied=fakeFetch([['/auth/v1/user',user],['/rest/v1/rpc/',route('POST',()=>json(400,{code:'42501',message:'Account invitation denied'}))]]);
 let res=await createAccountInviteHandler({fetch:denied,environment:env})(request({action:'invite',workspaceId:WS,email:'a@b.ph',displayName:'A B'}));
 assert.equal(res.status,403);assert.equal((await res.json()).message,'Account invitation denied');
 assert.ok(!denied.calls.some(c=>c.url.includes('/auth/v1/invite')),'no email when SQL refuses');
 const exists=fakeFetch([['/auth/v1/user',user],['prepare',route('POST',()=>json(200,{...invite,email:'a@b.ph'}))],['/auth/v1/invite',route('POST',()=>json(422,{msg:'email exists'}))]]);
 res=await createAccountInviteHandler({fetch:exists,environment:env})(request({action:'invite',workspaceId:WS,email:'a@b.ph',displayName:'A B'}));
 assert.equal(res.status,409);
 res=await createAccountInviteHandler({fetch:fakeFetch([]),environment:env})(request({action:'invite'},{origin:'https://evil.example'}));
 assert.equal(res.status,403);
 res=await createAccountInviteHandler({fetch:fakeFetch([]),environment:env})(request({action:'cancel',inviteId:INV},{token:''}));
 assert.equal(res.status,401);
 assert.throws(()=>parseInviteRequest({action:'invite',workspaceId:WS,email:'a@b.ph',displayName:'A B',workspaceRole:'owner'}),/Admin, Member or Viewer/);
 assert.throws(()=>parseInviteRequest({action:'delete-user'}),/Unknown action/);
 assert.deepEqual(adminHeaders('a.b.c'),{apikey:'a.b.c','Content-Type':'application/json',Authorization:'Bearer a.b.c'});
});

test('cancel removes only an unconfirmed invited account',async()=>{
 const routes=[['/auth/v1/user',user],['apsyntra_account_invite_cancel_v1',route('POST',()=>json(200,{...invite,userId:NEW,status:'cancelled'}))],
  ['/auth/v1/admin/users/',route('GET',()=>json(200,{id:NEW,email_confirmed_at:null}))],['/auth/v1/admin/users/',route('DELETE',()=>json(200,{}))]];
 const f2=fakeFetch(routes);
 let res=await createAccountInviteHandler({fetch:f2,environment:env})(request({action:'cancel',inviteId:INV}));
 assert.equal(res.status,200);assert.equal((await res.json()).account,'removed');
 assert.ok(f2.calls.some(c=>c.method==='DELETE'&&c.headers.apikey===SECRET));
 const confirmed=fakeFetch([routes[0],routes[1],['/auth/v1/admin/users/',route('GET',()=>json(200,{id:NEW,email_confirmed_at:'2026-01-01'}))]]);
 res=await createAccountInviteHandler({fetch:confirmed,environment:env})(request({action:'cancel',inviteId:INV}));
 assert.equal((await res.json()).account,'kept');
 assert.ok(!confirmed.calls.some(c=>c.method==='DELETE'));
});

test('browser client validates, calls only the Edge Function and the read RPC',async()=>{
 assert.throws(()=>accountInviteDraft({displayName:'A',email:'a@b.ph'}),/full name/);
 assert.throws(()=>accountInviteDraft({displayName:'Ann B',email:'nope'}),/valid work email/);
 assert.deepEqual(accountInviteDraft({displayName:' Ann B ',email:'ANN@B.PH',department:'',jobTitle:'',workspaceRole:'viewer'}),
  {displayName:'Ann B',email:'ann@b.ph',department:null,jobTitle:null,workspaceRole:'viewer'});
 assert.throws(()=>normalizeAccountInvites({contract:'x',workspaceId:WS,invites:[]},WS));
 const sent=[];
 const client=new AccountInviteClient({api:{rpc:async(n,a)=>({contract:'apsyntra-account-invites-v1',workspaceId:a.p_workspace_id,invites:[invite]})},
  auth:{authorized:async(path,opts)=>{sent.push([path,opts]);return {ok:true,invite:{...invite,userId:NEW}};}}});
 assert.equal((await client.list(WS))[0].email,'new@x.ph');
 await client.invite(WS,{displayName:'New Person',email:'new@x.ph'});
 assert.equal(sent[0][0],'/functions/v1/apsyntra-account-invite');assert.equal(sent[0][1].retryUnauthorized,false);
 const timeout=new AccountInviteClient({api:{},auth:{authorized:async()=>{throw Object.assign(new Error('x'),{status:0});}}});
 await assert.rejects(timeout.cancel(invite),/not confirmed/);
});

test('invite email link opens "Set your password", like a recovery link',async()=>{
 const replaced=[];
 const cb=captureAuthReturn({search:'?auth_action=invite',hash:'#access_token='+'t'.repeat(40)+'&type=invite',pathname:'/APSYNTRACRM/'},{replaceState:(s,t,u)=>replaced.push(u)});
 assert.deepEqual(cb,{kind:'invite',accessToken:'t'.repeat(40)});
 assert.deepEqual(replaced,['/APSYNTRACRM/#/reset-password']);
 const hashed=captureAuthReturn({search:'?auth_action=invite&token_hash='+'h'.repeat(40)+'&type=invite',hash:'',pathname:'/'},{});
 const calls=[];
 const ctx=await inspectRecoveryToken({call:async(path,o)=>{calls.push([path,o?.body]);return path==='/auth/v1/verify'?{access_token:'v'.repeat(40)}:{id:NEW};}},hashed);
 assert.deepEqual(calls[0],['/auth/v1/verify',{type:'invite',token_hash:'h'.repeat(40)}]);
 assert.equal(ctx.accountSetup,true);
 const html=renderAuthMarkup({mode:'reset',resetReady:true,accountSetup:true});
 assert.match(html,/Set your password/);assert.match(html,/>Set password</);
 assert.match(renderAuthMarkup({mode:'reset',resetReady:true}),/>Update password</);
});

test('Teams shows Add employee and waiting invitations to System Admins only',()=>{
 assert.equal(renderAccountInvites({status:'denied'}),'');
 const html=renderAccountInvites({status:'ready',invites:[{...invite,lastSentAt:'2026-12-30T05:00:00Z',sendCount:2}],formOpen:true,
  catalog:[{name:'Information Technology',kind:'department'},{name:'On-The-Job Training (Intern)',kind:'internship'}]});
 assert.match(html,/id="aps-ws-acct-email" name="email" type="email"/);
 assert.match(html,/<option value="Information Technology">/);
 assert.doesNotMatch(html,/<option value="On-The-Job Training \(Intern\)">/,'interns use the shared OJT login');
 assert.match(html,/New Person<\/span><small>new@x\.ph · Information Technology · Developer · Member<\/small>/);
 assert.match(html,/\(2 times\)/);assert.match(html,/data-aps-ws-acct-action="resend"/);
 assert.match(renderTeamsPanel({people:[],departments:[],renderAvatar:()=>'',accounts:{status:'ready',invites:[]},page:'accounts'}),/New employee accounts/);
 assert.doesNotMatch(renderTeamsPanel({people:[],departments:[],renderAvatar:()=>'',page:'accounts'}),/New employee accounts/);
});

test('migration: System Admin only, server secret never in SQL, provisioning hook before company provisioning',()=>{
 const sql=readFileSync('supabase/migrations/20261230130000_cp_ws_account_invite_06.sql','utf8');
 assert.match(sql,/^BEGIN;/m);assert.match(sql,/^COMMIT;/m);
 assert.match(sql,/AND public\.is_platform_admin\(p_actor\)/);
 assert.match(sql,/AND private\.apsyntra_workspace_role_manager\(p_actor, p_workspace\)/);
 assert.match(sql,/invite_result:=private\.apsyntra_account_invite_provision\(p_user_id\);\n  IF invite_result IS NOT NULL THEN RETURN invite_result; END IF;\n END;\n\n DECLARE company_result jsonb;/);
 assert.match(sql,/REVOKE ALL ON FUNCTION private\.apsyntra_account_inviter/);
 assert.match(sql,/FROM PUBLIC, anon;\nGRANT EXECUTE ON FUNCTION public\.apsyntra_account_invite_prepare_v1/);
 assert.doesNotMatch(sql,/service_role|secret_key|DROP TABLE|DISABLE TRIGGER/i);
 const edge=readFileSync('supabase/functions/apsyntra-account-invite/handler.js','utf8');
 assert.match(edge,/rest\/v1\/rpc\/'\+name,\{method:'POST',\n   headers:\{apikey:env\.publishableKey,Authorization:authorization/);
 const app=readFileSync('frontend/app.js','utf8');
 assert.doesNotMatch(readFileSync('frontend/account-invite-client.js','utf8'),/service_role|serverSecret|sb_secret/i);
 assert.match(app,/accountSetup:mode==='reset'&&recoveryContext\?\.accountSetup===true/);
});
