// CP-WM-INVITATION-WORKFLOW-01 — workspace email invitation repair.
// Admins and System Admins can manage invitations; failures are reported by cause.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WorkspaceInvitationManagementClient,invitationServerReason}
 from '../workspace-invitation-management.js';
import {WorkspaceInvitationClient} from '../workspace-invitation-client.js';
import {invitationHistoryErrorMessage,invitationRefusalMessage}
 from '../workspace-ui.js';

const actor='11111111-1111-4111-8111-111111111111';
const ws='22222222-2222-4222-8222-222222222222';
const other='33333333-3333-4333-8333-333333333333';
const request='55555555-5555-4555-8555-555555555555';
const context={user_id:actor,workspace_id:ws,profile:{status:'active'}};
const httpError=(status,code='')=>Object.assign(new Error('server'),{status,code});

function manager({fail=null,reply=null,ctx=context}={}){
 const calls=[];
 const auth={userId:actor,getVerifiedUser:async()=>({id:actor}),
  authorized:async(path,args)=>{calls.push({path,args});if(fail)throw fail;return reply;}};
 return {calls,client:new WorkspaceInvitationManagementClient({auth,api:{context:async()=>ctx},enabled:true})};
}
function sender(fail){
 const calls=[];
 const auth={userId:actor,getVerifiedUser:async()=>({id:actor}),
  authorized:async(path,args)=>{calls.push({path,args});throw fail;}};
 return {calls,client:new WorkspaceInvitationClient({auth,api:{context:async()=>context},enabled:true})};
}
const sendRequest={workspaceId:ws,requestId:request,email:'New.Person@Example.com',role:'member'};

test('history: an empty listing is a success, not an error',async()=>{
 const {client}=manager({reply:{schemaVersion:1,workspaceId:ws,authorized:true,invitations:[],delivery:[]}});
 const listing=await client.list(ws);
 assert.equal(listing.status,'SIGNED_MANAGER_LIST');
 assert.equal(listing.invitations.length,0);
});

test('history: a missing Edge route is a deployment gap, not an authorization denial',async()=>{
 const {client}=manager({fail:httpError(404)});
 await assert.rejects(client.list(ws),{status:503,code:'INVITATION_BACKEND_NOT_DEPLOYED'});
});

test('history: a server denial stays 403 and keeps the manager-required reason',async()=>{
 for(const fail of [httpError(403,'INVITATION_MANAGER_REQUIRED'),httpError(403)]){
  const {client}=manager({fail});
  await assert.rejects(client.list(ws),{status:403,code:'INVITATION_MANAGER_REQUIRED'});
 }
 const unavailable=manager({fail:httpError(503)});
 await assert.rejects(unavailable.client.list(ws),{status:503});
 const signedOut=manager({fail:httpError(401)});
 await assert.rejects(signedOut.client.list(ws),{status:401});
});

test('history: another selected workspace is refused before any request (isolation)',async()=>{
 const {calls,client}=manager({ctx:{...context,workspace_id:other}});
 await assert.rejects(client.list(ws),{status:403,code:'WORKSPACE_CONTEXT_CHANGED'});
 assert.equal(calls.length,0);
 const foreign=manager({reply:{schemaVersion:1,workspaceId:other,authorized:true,invitations:[]}});
 await assert.rejects(foreign.client.list(ws),{status:409});
});

test('history: unknown server codes are never trusted as reasons',()=>{
 assert.equal(invitationServerReason(httpError(403,'INVITATION_ALREADY_MEMBER')),'INVITATION_ALREADY_MEMBER');
 assert.equal(invitationServerReason(httpError(403,'<script>')),'');
 assert.equal(invitationServerReason(null),'');
});

test('send: definitive refusals keep their reason; unknown failures stay unconfirmed',async()=>{
 for(const [status,code] of [[403,'INVITATION_ALREADY_MEMBER'],[403,'INVITATION_ALREADY_PENDING'],
  [429,'INVITATION_RATE_LIMITED'],[403,'INVITATION_MANAGER_REQUIRED']]){
  const {calls,client}=sender(httpError(status,code));
  await assert.rejects(client.send(sendRequest),e=>e.status===status&&e.code===code&&/No email was sent/.test(e.message));
  assert.equal(calls.length,1);
  assert.equal(calls[0].args.body.email,'new.person@example.com');
  assert.equal(calls[0].args.retryUnauthorized,false);
 }
 // A known code with an unexpected status is not definitive.
 const mismatched=sender(httpError(503,'INVITATION_ALREADY_MEMBER'));
 await assert.rejects(mismatched.client.send(sendRequest),{status:409});
 const generic=sender(httpError(403));
 await assert.rejects(generic.client.send(sendRequest),e=>e.status===403&&!e.code);
});

test('send: invalid email addresses never reach the server',async()=>{
 for(const email of ['','not-an-email','a@b','two@example.com,three@example.com','<x>@example.com']){
  const {calls,client}=sender(httpError(500));
  await assert.rejects(client.send({...sendRequest,email}),{status:400});
  assert.equal(calls.length,0);
 }
});

test('UI: history failures are distinct from an empty history and from each other',()=>{
 const messages=[
  invitationHistoryErrorMessage({status:503,code:'INVITATION_BACKEND_NOT_DEPLOYED'}),
  invitationHistoryErrorMessage({status:403,code:'WORKSPACE_CONTEXT_CHANGED'}),
  invitationHistoryErrorMessage({status:403,code:'INVITATION_MANAGER_REQUIRED'}),
  invitationHistoryErrorMessage({status:503}),
  invitationHistoryErrorMessage({status:401}),
  invitationHistoryErrorMessage({status:409})
 ];
 assert.equal(new Set(messages).size,messages.length);
 for(const m of messages)assert.doesNotMatch(m,/No invitations are recorded/);
 assert.match(messages[2],/owners and admins/);
 const ui=readFileSync('frontend/workspace-ui.js','utf8');
 assert.match(ui,/No invitations are recorded for this workspace yet\./);
 assert.match(ui,/Invitation history is not available in this view\./);
});

test('UI: definitive refusals say why and that no email was sent',()=>{
 for(const code of ['INVITATION_ALREADY_MEMBER','INVITATION_ALREADY_PENDING','INVITATION_RATE_LIMITED',
  'INVITATION_MANAGER_REQUIRED','INVITATION_FEATURE_DISABLED','WORKSPACE_CONTEXT_CHANGED'])
  assert.match(invitationRefusalMessage({code}),/No email was sent\./);
 assert.equal(invitationRefusalMessage({code:'SOMETHING_ELSE'}),'');
 assert.equal(invitationRefusalMessage(null),'');
});

test('migration: admins added as managers without weakening any existing guard',()=>{
 const sql=readFileSync('supabase/migrations/20261229131000_workspace_invite_admin_managers.sql','utf8');
 const body=sql.replace(/--[^\n]*/g,'');
 assert.match(body,/CREATE OR REPLACE FUNCTION private\.ws02d_sender_authorized\(p_workspace uuid, p_actor uuid\)/);
 assert.match(body,/public\.current_workspace_id\(p_actor\) = p_workspace/);
 assert.match(body,/m\.active\)/);
 assert.match(body,/r\.relation = 'owner'/);
 assert.match(body,/apsyntra_role_bootstrap_identities/);
 assert.match(body,/OR private\.wm_is_workspace_board_admin\(p_actor, p_workspace\)/);
 assert.match(body,/REVOKE ALL ON FUNCTION private\.ws02d_sender_authorized\(uuid,uuid\)\s+FROM PUBLIC, anon, authenticated;/);
 assert.doesNotMatch(body,/\bGRANT\b/i);
 assert.doesNotMatch(body,/\bDROP\b|DISABLE TRIGGER|ALTER TABLE|work_board_members|apsyntra_workspace_people_v1/i);
});

test('regression: board ownership and workspace people migrations are untouched and registered',()=>{
 const manifest=JSON.parse(readFileSync('supabase/migration-source-manifest.json','utf8'));
 const files=new Set(manifest.forward_migrations.map(m=>m.file));
 for(const file of ['20261229110000_board_admins_default_owners.sql',
  '20261227210000_workspace_people_overview.sql',
  '20261229131000_workspace_invite_admin_managers.sql'])assert.ok(files.has(file),file);
});

test('edge: only exact SQL refusals become reason codes; other errors stay generic',()=>{
 const edge=readFileSync('supabase/functions/_shared/ws02d-trusted.ts','utf8');
 for(const code of ['INVITATION_MANAGER_REQUIRED','INVITATION_ALREADY_MEMBER',
  'INVITATION_ALREADY_PENDING','INVITATION_RATE_LIMITED','INVITATION_RECIPIENT_MISMATCH'])
  assert.match(edge,new RegExp(code));
 assert.match(edge,/SQL_REASONS\.get\(message\)/);
 assert.match(edge,/return new RouteError\(503, 'Trusted invitation service unavailable'\)/);
 assert.doesNotMatch(edge,/SERVICE_ROLE/);
});
