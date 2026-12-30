// Actual disposable GoTrue/PostgREST/PG acceptance. Never target production.
import assert from 'node:assert/strict';
import {verifyBoardMentionPreferences} from './cp-crm-profile-settings-01d-signed-acceptance.mjs';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';

assert.equal(process.env.GITHUB_ACTIONS,'true','Disposable runner required');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
function local(value){const url=new URL(value);assert.ok(['127.0.0.1','localhost'].includes(url.hostname));return url;}
const api=local(status.API_URL).origin,dbUrl=local(status.DB_URL).toString();
const anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service);
const {Client}=createRequire(resolve(process.env.AVATAR_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});
const readName='apsyntra_own_profile_details_v1',writeName='apsyntra_own_profile_details_set_v1';
async function rpc(token,name,body){
 const response=await fetch(api+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:anon,authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
 return {status:response.status,body:await response.json()};
}
async function user(label,member){
 const email='personal-'+label+'-'+randomUUID()+'@example.invalid',password=randomBytes(25).toString('base64url');
 const res=await fetch(api+'/auth/v1/admin/users',{method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},body:JSON.stringify({email,password,email_confirm:true})});
 assert.equal(res.ok,true);const {id}=await res.json();
 await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set status='active',platform_role='employee'",[id,email,'Profile '+label]);
 if(member)await db.query('insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true',[workspaceId,id]);
 else await db.query('update public.workspace_members set active=false where user_id=$1',[id]);
 const login=await fetch(api+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:anon,'content-type':'application/json'},body:JSON.stringify({email,password})});
 assert.equal(login.status,200);const session=await login.json();assert.equal(session.user.id,id);
 const identity=await fetch(api+'/auth/v1/user',{headers:{apikey:anon,authorization:'Bearer '+session.access_token}});
 assert.equal(identity.status,200);assert.equal((await identity.json()).id,id);
 if(member){
  // Auth provisioning may also create the user's personal Main Workspace,
  // which wins the resolver's earliest-membership fallback. The profile RPC
  // deliberately requires the signed session's selected workspace: establish
  // that scope through the same canonical selector the real CRM uses.
  const context=expect(await rpc(session.access_token,'wm_auth_access_context',{}),200);
  assert.equal(context.user_id,id);assert.equal(context.profile.status,'active');
  assert.ok(context.workspace_id,'Signed account has no current workspace');
  const sessionId=JSON.parse(Buffer.from(session.access_token.split('.')[1],'base64url').toString()).session_id;
  const state=(await db.query(`select
   exists(select 1 from auth.sessions where id=$1 and user_id=$2 and (not_after is null or not_after>now())) as valid_session,
   exists(select 1 from auth.users where id=$2 and email_confirmed_at is not null and is_anonymous is false) as verified_actor,
   exists(select 1 from public.workspace_members where user_id=$2 and workspace_id=$3 and active is true) as active_target,
   coalesce((select workspace_id=$3 from public.workspace_members where user_id=$2 and active is true order by created_at asc limit 1),false) as fallback_is_target,
   exists(select 1 from private.ws01_lifecycle_flags where id is true and selection_enabled is true) as selection_enabled
   `,[sessionId,id,workspaceId])).rows[0];
  assert.ok(state.valid_session&&state.verified_actor&&state.active_target&&state.selection_enabled,'Verified workspace prerequisites missing');
  console.log('PROFILE_DETAILS_SIGNED_SCOPE '+JSON.stringify({fixture:label,currentIsTarget:context.workspace_id===workspaceId,...state}));
  if(context.workspace_id!==workspaceId){
   const selection=expect(await rpc(session.access_token,'wm_ws01_select',{
    p_workspace_id:workspaceId,p_expected_workspace_id:context.workspace_id
   }),200);
   assert.equal(selection.workspaceId,workspaceId);assert.equal(selection.previousWorkspaceId,context.workspace_id);
  }
  // Guard against a successful receipt with a stale resolver: independently
  // re-read the signed CRM context, rather than setting session choices as DBA.
  const after=expect(await rpc(session.access_token,'wm_auth_access_context',{}),200);
  assert.equal(after.user_id,id);assert.equal(after.workspace_id,workspaceId);
  assert.equal(after.profile.status,'active');
 }
 return {id,token:session.access_token};
}
const empty={p_phone:null,p_mobile:null,p_location:null,p_birth_month:null,p_birth_day:null,p_work_anniversary:null};
const body=(revision,values={})=>({p_workspace_id:workspaceId,p_expected_revision:revision,...empty,...values});
const readArgs={p_workspace_id:workspaceId};
const read=(person)=>rpc(person.token,readName,readArgs);
const write=(person,revision,values)=>rpc(person.token,writeName,body(revision,values));
const expect=(result,statusCode)=>{assert.equal(result.status,statusCode,JSON.stringify({status:result.status,code:result.body?.code,message:result.body?.message}));return result.body;};
await db.connect();
try{
 // Stage-G deliberately freezes the Dec. 5 migration ledger. The canonical
 // workspace people read and directory/title contract were registered later.
 // Replay their exact, manifest-verified files on this disposable stack only,
 // in dependency order; do not synthesize private tables or alter authority.
 const directoryMigrations=[
  ['20261227210000_workspace_people_overview.sql','956800dbebe5e274181e8a57f1fbaf9b14705a1cb7ee856bbb068a3032f71513'],
  ['20261229170000_cp_ws_teams_directory_01.sql','e32d1b6d8ec7cc0f6a102f0b957120364151487ff425011ff5dc5ac2273b9ce2'],
 ];
 const dependencies=(await db.query(`select
  to_regprocedure('private.ws01_signed_actor_session()') is not null as signed_session,
  to_regclass('private.apsyntra_org_teams') is not null as teams,
  to_regclass('private.apsyntra_org_team_members') is not null as team_members,
  to_regclass('private.tt_employee_departments') is not null as departments,
  to_regprocedure('public.apsyntra_workspace_people_v1(uuid)') is null as frozen_people,
  to_regclass('private.apsyntra_employee_job_titles') is null as frozen_titles`)).rows[0];
 assert.ok(dependencies.signed_session&&dependencies.teams&&dependencies.team_members&&dependencies.departments,
  'Frozen disposable signed workspace dependencies are missing');
 assert.ok(dependencies.frozen_people&&dependencies.frozen_titles,
  'Frozen disposable directory history changed; verify replay before applying migrations');
 for(const [file,sha256] of directoryMigrations){
  const bytes=await readFile('supabase/migrations/'+file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha256,'Registered migration bytes changed: '+file);
  await db.query(bytes.toString('utf8'));
 }
 const directory=(await db.query(`select
  to_regclass('private.apsyntra_employee_job_titles') is not null as titles,
  to_regprocedure('public.apsyntra_workspace_people_v1(uuid)') is not null as read,
  to_regprocedure('public.apsyntra_workspace_employee_set_v1(uuid,uuid,text,text)') is not null as write`)).rows[0];
 assert.ok(directory.titles&&directory.read&&directory.write,'Canonical directory replay incomplete');
 console.log('PROFILE_DETAILS_DIRECTORY_REPLAY_PASS exact two registered source migrations applied only to disposable stack');
 // The exact signed-tested SQL is now registered in the production ledger.
 // This disposable replay still excludes it; validate byte identity with the
 // accepted candidate and apply the registered migration exactly once.
 const registered=await readFile('supabase/migrations/20261230060916_cp_crm_profile_settings_01b.sql');
 const tested=await readFile('sql/candidates/cp-crm-profile-settings-01b.sql');
 assert.deepEqual(registered,tested,'Registered personal profile migration differs from signed-tested SQL');
 assert.equal(createHash('sha256').update(registered).digest('hex'),'e83fc29a4867e1d1f2f0899b4105840584b60ed92362dbcfc748ccd74eaf2591');
 assert.equal((await db.query("select to_regclass('private.apsyntra_personal_profile_details') is null as missing")).rows[0].missing,true,'Personal profile migration already replayed');
 await db.query(registered.toString('utf8'));
 await db.query("notify pgrst, 'reload schema'");
 const owner=await user('owner',true),peer=await user('peer',true),outsider=await user('outsider',false);
 const team=randomUUID();
 await db.query('insert into private.apsyntra_org_teams(id,workspace_id,name) values($1,$2,$3)',[team,workspaceId,'Private QA profile team']);
 await db.query('insert into private.apsyntra_org_team_members(workspace_id,team_id,user_id) values($1,$2,$3)',[workspaceId,team,owner.id]);
 await db.query('insert into private.tt_employee_departments(workspace_id,user_id,department,changed_by) values($1,$2,$3,$2) on conflict(workspace_id,user_id) do update set department=excluded.department',[workspaceId,owner.id,'Engineering']);
 await db.query('insert into private.apsyntra_employee_job_titles(workspace_id,user_id,job_title,changed_by) values($1,$2,$3,$2) on conflict(workspace_id,user_id) do update set job_title=excluded.job_title',[workspaceId,owner.id,'QA Engineer']);
 const ids=[owner.id,peer.id,outsider.id];
 const official=async()=> (await db.query(`select
 (select jsonb_agg(to_jsonb(p) order by p.id) from public.profiles p where p.id=any($1::uuid[])) profiles,
 (select jsonb_agg(to_jsonb(m) order by m.workspace_id,m.user_id) from public.workspace_members m where m.user_id=any($1::uuid[])) memberships,
 (select jsonb_agg(to_jsonb(j) order by j.workspace_id,j.user_id) from private.apsyntra_employee_job_titles j where j.user_id=any($1::uuid[])) titles,
 (select jsonb_agg(to_jsonb(d) order by d.workspace_id,d.user_id) from private.tt_employee_departments d where d.user_id=any($1::uuid[])) departments,
 (select jsonb_agg(to_jsonb(t) order by t.team_id,t.user_id) from private.apsyntra_org_team_members t where t.user_id=any($1::uuid[])) teams`,[ids])).rows[0];
 const before=await official();
 const row=async()=> (await db.query('select revision,updated_at,xmin::text from private.apsyntra_personal_profile_details where user_id=$1',[owner.id])).rows[0];
 const first=expect(await read(owner),200);
 assert.equal(first.actorId,owner.id);assert.equal(first.workspaceId,workspaceId);assert.equal(first.revision,0);
 assert.equal(first.phone,null);assert.equal(first.workAnniversary,null);
 assert.equal(first.jobTitle,'QA Engineer');assert.equal(first.department,'Engineering');assert.ok(first.teams.includes('Private QA profile team'));
 assert.equal(await row(),undefined);
 assert.equal(expect(await write(owner,0),200).revision,0);assert.equal(await row(),undefined);
 const values={p_phone:' +63 32 000 0000 ',p_mobile:'+63 900 000 0000',p_location:'Ce\u0301bu',p_birth_month:2,p_birth_day:29,p_work_anniversary:'2020-02-29'};
 const saved=expect(await write(owner,0,values),200);assert.equal(saved.revision,1);assert.equal(saved.location,'Cébu');assert.equal(saved.phone,'+63 32 000 0000');assert.equal(saved.birthDay,29);assert.equal(saved.workAnniversary,'2020-02-29');
 const inserted=await row();
 assert.deepEqual(expect(await read(owner),200),saved);
 assert.deepEqual(expect(await write(owner,0,values),200),saved,'Lost-response replay must be idempotent');
 assert.deepEqual(await row(),inserted);
 assert.equal(expect(await write(owner,0,{p_location:'Stale draft'}),409).code,'PT409');assert.deepEqual(await row(),inserted);
 for(const bad of [{p_location:'<script>'},{p_phone:'bad\u0001phone'},{p_birth_month:2,p_birth_day:30},{p_birth_month:1},{p_location:'x'.repeat(121)},{p_work_anniversary:'infinity'}]){
  assert.ok((await write(owner,1,bad)).status>=400);assert.deepEqual(await row(),inserted);
 }
 const peerRead=expect(await read(peer),200);assert.equal(peerRead.actorId,peer.id);assert.equal(peerRead.location,null);assert.equal(peerRead.revision,0);assert.ok(!peerRead.teams.includes('Private QA profile team'));
 const peerSaved=expect(await write(peer,0,{p_location:'Peer only'}),200);assert.equal(peerSaved.actorId,peer.id);assert.deepEqual(await row(),inserted);
 for(const endpoint of [readName,writeName]){
  const args=endpoint===readName?readArgs:body(1,{p_location:'Denied'});
  assert.ok((await rpc(anon,endpoint,args)).status>=400);
  assert.ok((await rpc(outsider.token,endpoint,args)).status>=400);
  assert.ok((await rpc(owner.token,endpoint,{...args,p_workspace_id:randomUUID()})).status>=400);
  assert.ok((await rpc(peer.token,endpoint,{...args,p_user_id:owner.id})).status>=400);
 }
 assert.equal((await db.query("select has_table_privilege('authenticated','private.apsyntra_personal_profile_details','SELECT,INSERT,UPDATE,DELETE') allowed")).rows[0].allowed,false);
 assert.deepEqual(await row(),inserted);
 const cleared=expect(await write(owner,1),200);assert.equal(cleared.revision,2);for(const key of ['phone','mobile','location','birthMonth','birthDay','workAnniversary'])assert.equal(cleared[key],null);
 assert.deepEqual(expect(await read(owner),200),cleared);
 assert.deepEqual(await official(),before,'Existing profile, role, email and organization records changed');
 await verifyBoardMentionPreferences({db,rpc,user,workspaceId,owner,peer,outsider,anon});
 const sessionId=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url').toString()).session_id;
 await db.query('delete from auth.sessions where id=$1 and user_id=$2',[sessionId,owner.id]);
 assert.ok((await read(owner)).status>=400,'Revoked session retained profile read');
 assert.ok((await write(owner,2,{p_location:'Revoked'})).status>=400);
 assert.equal((await row()).revision,'2');
 console.log('PROFILE_DETAILS_SIGNED_PASS genuine owner/peer isolation, revoked/anon/foreign denial, canonical Teams, Unicode and dates, no-op/replay/conflict, clear and unchanged official records');
}finally{await db.end();}
