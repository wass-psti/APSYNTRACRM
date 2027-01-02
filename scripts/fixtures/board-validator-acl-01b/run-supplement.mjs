import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';

// Preserve the certified primary 67-source test exactly, extending only explicit
// instrumentation points in a disposable temporary copy. No business assertion removed.
assert.equal(process.env.GITHUB_ACTIONS,'true');
const primary=resolve('scripts/fixtures/board-validator-acl-01b/signed-acceptance.mjs');
const bytes=await readFile(primary);
assert.equal(createHash('sha256').update(bytes).digest('hex'),'23a1b429e9d57874008e179592c767db690c9d0576ab1faa9e05ed0f0cf2392c');
let source=bytes.toString('utf8');
function appendOnce(anchor,addition){
 const idx=source.indexOf(anchor);
 assert.ok(idx>=0&&source.indexOf(anchor,idx+anchor.length)===-1,'Unexpected primary hook: '+anchor.slice(0,80));
 source=source.slice(0,idx+anchor.length)+addition+source.slice(idx+anchor.length);
}
appendOnce("const dir=process.env.BOARD_IMPORT_DRAFT_DIR;",`
const {verifyNotificationSourcesInstalled,verifyNotificationReplayStep,checkNotificationArm,verifyNotificationCatalog,notificationSnapshot}=await import(${JSON.stringify(new URL('./notification-acceptance.mjs',import.meta.url).href)});
const {verifyEmailCatalog,checkEmailArm,emailSnapshot}=await import(${JSON.stringify(new URL('./email-compat.mjs',import.meta.url).href)});
const notificationContext={first,sql,actor,rpc,expect,request,ws};
`);

// Insert immediately after the initial exact Board/Storage preflight, before
// catalog and ACL snapshots. Use the longer unique anchor above, then splice.
const catalogAnchor=" await verifyBoardStorageDependencyCatalog();\n\n\n const expectedTeam=";
assert.equal(source.split(catalogAnchor).length,2,'Unique catalog install anchor required');
source=source.replace(catalogAnchor," await verifyBoardStorageDependencyCatalog();\n await verifyNotificationSourcesInstalled(notificationContext);\n await verifyEmailCatalog(notificationContext);\n\n\n const expectedTeam=");
const manifestAnchor=" const manifest=JSON.parse(await readFile(resolve(dir,'forward-replay-proposed.json'),'utf8'));";
assert.equal(source.split(manifestAnchor).length,2,'Unique primary manifest read required');
source=source.replace(manifestAnchor," const manifest=JSON.parse(await readFile(process.env.BOARD_IMPORT_TEMP_MANIFEST,'utf8'));");
const replayAnchor="  await sql(bytes.toString('utf8'));";
assert.equal(source.split(replayAnchor).length,2,'Unique primary registered replay loop required');
source=source.replace(replayAnchor,"  await verifyNotificationReplayStep(notificationContext,file,'before');\n"+replayAnchor+"\n  await verifyNotificationReplayStep(notificationContext,file,'after');");
const candidateAnchor=" const candidate=await readFile(resolve(dir,'board-type-validator-acl.sql'));";
assert.equal(source.split(candidateAnchor).length,2);
source=source.replace(candidateAnchor," const baselineNotificationArm=await checkNotificationArm(notificationContext,'baseline');\n const baselineEmailArm=await checkEmailArm(notificationContext,'baseline');\n const beforeEmailAcl=await emailSnapshot(notificationContext);\n const beforeNotificationAcl=await notificationSnapshot(notificationContext);\n"+" const candidate=await readFile(resolve(\'supabase/migrations/20270102011712_cp_crm_repo_audit_board_validator_acl_01b.sql\'));");
appendOnce("assert.deepEqual(await state(),beforeMigrationRows,'ACL-only candidate changed business records');","\n assert.deepEqual(await notificationSnapshot(notificationContext),beforeNotificationAcl,'ACL changed notification or hierarchy records');\n assert.deepEqual(await emailSnapshot(notificationContext),beforeEmailAcl,'ACL changed queue or email prefs');\n await verifyEmailCatalog(notificationContext);\n await verifyNotificationCatalog(notificationContext);");
const reapplyAnchor=" const beforeReapply=await state();";
assert.equal(source.split(reapplyAnchor).length,2);
source=source.replace(reapplyAnchor," const candidateNotificationArm=await checkNotificationArm(notificationContext,'candidate');\n assert.deepEqual(candidateNotificationArm,baselineNotificationArm);\n const candidateEmailArm=await checkEmailArm(notificationContext,'candidate');\n assert.deepEqual(candidateEmailArm,baselineEmailArm);\n const beforeEmailReapply=await emailSnapshot(notificationContext);\n const beforeNotificationReapply=await notificationSnapshot(notificationContext);\n"+reapplyAnchor);
appendOnce("assert.deepEqual(await state(),beforeReapply,'Idempotent ACL reapply changed records');","\n assert.deepEqual(await notificationSnapshot(notificationContext),beforeNotificationReapply);\n assert.deepEqual(await emailSnapshot(notificationContext),beforeEmailReapply);");
const rollbackAnchor=" const beforeRollbackRows=await state();";
assert.equal(source.split(rollbackAnchor).length,2);
source=source.replace(rollbackAnchor," const beforeEmailRollback=await emailSnapshot(notificationContext);\n const beforeNotificationRollback=await notificationSnapshot(notificationContext);\n"+rollbackAnchor);
appendOnce("assert.deepEqual(await state(),beforeRollbackRows,'ACL rollback changed records');","\n assert.deepEqual(await notificationSnapshot(notificationContext),beforeNotificationRollback,'ACL rollback changed notification or hierarchy records');\n assert.deepEqual(await emailSnapshot(notificationContext),beforeEmailRollback);\n await verifyEmailCatalog(notificationContext);\n await verifyNotificationCatalog(notificationContext);");
appendOnce("assert.deepEqual(await state(),beforeRollbackRows,'Read-only rollback raw checks changed records');","\n assert.deepEqual(await notificationSnapshot(notificationContext),beforeNotificationRollback);\n assert.deepEqual(await emailSnapshot(notificationContext),beforeEmailRollback);\n const restoredNotificationArm=await checkNotificationArm(notificationContext,'rollback');\n const restoredEmailArm=await checkEmailArm(notificationContext,'rollback');\n assert.deepEqual(restoredEmailArm,baselineEmailArm);\n console.log('NOTIFICATIONS20_21_GENUINE_SUPPLEMENT_PASS',JSON.stringify({baselineEmailArm,candidateEmailArm,restoredEmailArm,registeredReplayCount:73,noDelivery:true}));\n assert.deepEqual(restoredNotificationArm,baselineNotificationArm);\n console.log('NOTIFICATIONS19_GENUINE_SUPPLEMENT_PASS',JSON.stringify({baselineNotificationArm,candidateNotificationArm,restoredNotificationArm,sourceCount:4,primaryReplay:67,noNewAclRegression:true,legacySystemAssigneeKnownFailure:true}));");
const temp=await mkdtemp(join(tmpdir(),'notification-signed-'));
try{
 const {mergeReplayManifest,verifySourceFiles}=await import('./notification-acceptance.mjs');
 const {extendReplayManifest,verifyEmailSources}=await import('./email-compat.mjs');
 const manifestBytes=await readFile(resolve('scripts/fixtures/board-validator-acl-01b/forward-replay-proposed.json'));
 assert.equal(createHash('sha256').update(manifestBytes).digest('hex'),'ea114a79e403fcf78bfeb7d2b2298fba289bad61339e902332893a447f391ff8');
 const merged=extendReplayManifest(mergeReplayManifest(JSON.parse(manifestBytes)));
 await verifyEmailSources();
 const mergedPath=join(temp,'forward-replay73.json');
 await writeFile(mergedPath,JSON.stringify(merged),{mode:0o600});
 console.log('EXACT_TEMPORARY_REPLAY_73_ORDER_PASS',Object.keys(merged).slice(-12));
 const file=join(temp,'primary-with-supplement.mjs');
 await writeFile(file,source,{mode:0o600});
 const syntax=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});
 assert.equal(syntax.status,0);
 if(process.argv.includes('--check-only')){
  if(process.argv.includes('--verify-sources'))await verifySourceFiles();
  console.log('EXACT_PRIMARY_HOOKS_SYNTAX_PASS');
 }
 else{
  assert.ok(process.argv[2]&&!process.argv[2].startsWith('--'),'Local stack status required');
  const r=spawnSync(process.execPath,[file,process.argv[2]],{stdio:'inherit',env:{...process.env,BOARD_IMPORT_TEMP_MANIFEST:mergedPath}});
  assert.equal(r.status,0,'Signed disposable acceptance failed');
 }
}finally{await rm(temp,{recursive:true,force:true});}
