import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(process.env.GITHUB_ACTIONS,'true');
const sourceDir=resolve(process.env.ROW_CORE_NOTIFICATION_SOURCE);
assert.ok(sourceDir.endsWith('/row-core-notifications21-sources'));
const sources=[
  [
    "supabase/migrations/20261230060916_cp_crm_profile_settings_01b.sql",
    "e83fc29a4867e1d1f2f0899b4105840584b60ed92362dbcfc748ccd74eaf2591",
    "20261230060916",
    "1.sql"
  ],
  [
    "supabase/migrations/20261230092231_cp_crm_profile_settings_01d.sql",
    "a0e30b77bf42688632c5062f9f7acaf8d3674acb1ba7f0be67bfe05ab98dae9d",
    "20261230092231",
    "2.sql"
  ],
  [
    "sql/cp-board-profile-notifications-18/apply.sql",
    "73c51f4052140f46e18b211c263c60fd96a88fbb0aa633ad0a3e256fb69d241e",
    "20270101142102",
    "3.sql"
  ],
  [
    "sql/cp-board-profile-notifications-19/apply.sql",
    "c3a043851c0e7126c69ce4b6d3f61f4e86e922dadcdf95df367741ff8623195b",
    "20270101162158",
    "4.sql"
  ],
  [
    "sql/cp-board-profile-notifications-20/apply.sql",
    "1c56672f3edfe7fb03affd9747367ce13a3d2be65929fbf53e5d6d86065fae54",
    "20270101193304",
    "5.sql"
  ],
  [
    "sql/cp-board-profile-notifications-21/apply.sql",
    "2ea4329a9869a4a5f14f25fd2f91321bd64d71bf5de65c793b737e53de9f84b7",
    "20270101202840",
    "6.sql"
  ]
];
for(const [path,hash,,file] of sources){
 const bytes=await readFile(path);
 assert.equal(sha(bytes),hash,path);
 // Only the six named verified sources. No schedule, external worker or cron.
 assert.ok(!path.includes('schedule.sql')&&!path.includes('worker_hardening'));
 await writeFile(join(sourceDir,file),bytes,{flag:'wx',mode:0o600});
}
await import('../board-import-row-core/prepare-script.mjs');
const generated='scripts/.board-import-row-core-generated.mjs';
let text=await readFile(generated,'utf8');
function replaceOnce(anchor,withText){
 assert.equal(text.split(anchor).length,2,'unique source hook: '+anchor.slice(0,100));
 text=text.replace(anchor,withText);
}
replaceOnce(" const manifest=JSON.parse(await readFile(resolve(dir,'forward-replay.json'),'utf8'));",` const {mergeProfileSources,installNotificationSources,installRegisteredValidatorAcl,assertValidatorAcl,verifyNotificationArm}=await import('./fixtures/board-import-row-core-notifications21/verify.mjs');
 const manifest=mergeProfileSources(JSON.parse(await readFile(resolve(dir,'forward-replay.json'),'utf8')));`);
replaceOnce(" const {verifyCore}=await import('./fixtures/board-import-row-core/verify-core.mjs');",` await installNotificationSources({ctx,api,dbUrl,sha,readFile});
 await installRegisteredValidatorAcl({ctx,api,dbUrl,sha,readFile});
 // Historical position replay verifies the raw validator's prior PUBLIC ACL.
 // The separately registered exact A migration is now installed and verified.
 // Update only that one expected ACL contract in the generated test context.
 const expectedValidator=boardStorageDependencies.find(d=>d.identity==='public.work_board_validate_column_type'&&d.args==='p_board_id uuid, p_column_id uuid, p_value jsonb');
 assert.deepEqual(expectedValidator,{identity:'public.work_board_validate_column_type',args:'p_board_id uuid, p_column_id uuid, p_value jsonb',body:'3024971c9dbea2787a5afe4a4633650f',prosecdef:true,proconfig:['search_path=public'],provolatile:'s',acl:[['postgres','postgres','EXECUTE',false],['postgres','PUBLIC','EXECUTE',false]]});
 expectedValidator.acl=[['postgres','postgres','EXECUTE',false],['postgres','service_role','EXECUTE',false]];
 await verifyBoardStorageDependencyCatalog();
 const beforeNotifications=await verifyNotificationArm({ctx,ws,api,dbUrl,anon,request,sha,identified:false});
 const {verifyCore}=await import('./fixtures/board-import-row-core/verify-core.mjs');`);
replaceOnce(" await verifyAdvanced({ctx,ws,api,anon,dbUrl,Client,sha,aclSnapshot,dbDeadlocks});",` await verifyAdvanced({ctx,ws,api,anon,dbUrl,Client,sha,aclSnapshot,dbDeadlocks});
 const afterNotifications=await verifyNotificationArm({ctx,ws,api,dbUrl,anon,request,sha,identified:true});
 await assertValidatorAcl(ctx,true);
 assert.deepEqual(afterNotifications,beforeNotifications,'Row-receipt migration changed native notification or import semantics');
 console.log('ROW_CORE_NOTIFICATIONS21_COMPATIBILITY_PASS',JSON.stringify(afterNotifications));`);
await writeFile(generated,text);
console.log('ROW_CORE_NOTIFICATION_PREPARED',sources.map(([path,hash])=>({path,hash})));
