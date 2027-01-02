// Positive native Doc acceptance bootstrap. Replays only exact registered
// sources in the previously certified chronological order, not test fixtures.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
assert.equal(process.env.GITHUB_ACTIONS,'true','Disposable CI only');
const stack=JSON.parse(await readFile(process.argv[2],'utf8'));
const api=new URL(stack.API_URL),url=new URL(stack.DB_URL);
assert.equal(api.origin,'http://127.0.0.1:54321');
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,'55432');
assert.ok(process.env.BOARD_IMPORT_TEST_DEPS);
const {Client}=createRequire(resolve(process.env.BOARD_IMPORT_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:url.toString()});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifestBytes=await readFile('scripts/fixtures/board-match-position-01/forward-replay.json');
assert.equal(hash(manifestBytes),'e575990e857753fd167fd0811e8b31a9f527085ae4a4280989bc32ffdefa0b18');
const original=Object.entries(JSON.parse(manifestBytes));assert.equal(original.length,66);
const profile=[
 ['supabase/migrations/20261230060916_cp_crm_profile_settings_01b.sql','e83fc29a4867e1d1f2f0899b4105840584b60ed92362dbcfc748ccd74eaf2591'],
 ['supabase/migrations/20261230092231_cp_crm_profile_settings_01d.sql','a0e30b77bf42688632c5062f9f7acaf8d3674acb1ba7f0be67bfe05ab98dae9d']
];
const version=path=>{const result=/\/(\d{14})_/.exec(path);assert.ok(result,path);return result[1];};
const ordered=[...original,...profile].sort(([a],[b])=>version(a).localeCompare(version(b)));
assert.equal(ordered.length,68);assert.equal(new Set(ordered.map(([p])=>version(p))).size,68);
assert.deepEqual(ordered.filter(([path])=>!profile.some(([p])=>p===path)),original);
for(const [path] of ordered)assert.match(path,/^(supabase\/migrations|sql\/(status-production-07|column-production-08)\/applied)\/[A-Za-z0-9_.-]+\.sql$/);
const tail=[
 ['supabase/migrations/20270101135046_cp_board_match_position_01.sql','6ef590b8fe2a13511cdc61521912bd2d99cc68175b9cc3eeceb00bd35e5a5e3b'],
 ['sql/cp-board-profile-notifications-18/apply.sql','73c51f4052140f46e18b211c263c60fd96a88fbb0aa633ad0a3e256fb69d241e'],
 ['sql/cp-board-profile-notifications-19/apply.sql','c3a043851c0e7126c69ce4b6d3f61f4e86e922dadcdf95df367741ff8623195b'],
 ['sql/cp-board-profile-notifications-20/apply.sql','1c56672f3edfe7fb03affd9747367ce13a3d2be65929fbf53e5d6d86065fae54'],
 ['sql/cp-board-profile-notifications-21/apply.sql','2ea4329a9869a4a5f14f25fd2f91321bd64d71bf5de65c793b737e53de9f84b7'],
 ['supabase/migrations/20270102011712_cp_crm_repo_audit_board_validator_acl_01b.sql','b48b394de846f2c62e9ada6a724457a7d71ef43f999b01577dfb1100816ede65'],
 ['supabase/migrations/20270102012029_cp_board_import_identified_row_receipt_core_01d3.sql','b946b5f955789db3fe47f989d1473fd442816406eb3689a0fab0f9ae0004a226'],
 ['supabase/migrations/20270102044617_cp_board_import_hierarchy_receipts_01d4c.sql','32a6a6c0c7c964327c079cb66e6bcff1afd85b847953b481742835463ee4e306']
];
const sources=[...ordered,...tail];
const files=[];
for(const [path,expected] of sources){
 const bytes=await readFile(path);assert.equal(hash(bytes),expected,path);
 assert.ok(!path.includes('schedule.sql')&&!path.includes('worker_hardening'));
 files.push([path,bytes.toString('utf8')]);
}
assert.equal(files.length,76);
await db.connect();
try{
 const before=await db.query("select to_regprocedure('public.wm_spreadsheet_formula_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text,jsonb)') is null as formula_absent,to_regprocedure('public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid)') is null as identified_absent");
 assert.deepEqual(before.rows[0],{formula_absent:true,identified_absent:true});
 for(const [path,sql] of files){await db.query(sql);console.log('Exact released source replayed',path);}
 const after=await db.query("select to_regprocedure('public.wm_spreadsheet_formula_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text,jsonb)') is null as formula_absent,to_regprocedure('public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid)') is not null as identified_present,to_regprocedure('public.wm_board_doc_save_v1(uuid,uuid,uuid,uuid,integer,text,jsonb,jsonb)') is not null as native_doc_present");
 assert.deepEqual(after.rows[0],{formula_absent:true,identified_present:true,native_doc_present:true});
 const ready=await db.query('select ready from private.apsyntra_board_email_worker_state_v1 where singleton');assert.equal(ready.rows[0]?.ready,false);
 console.log('EXACT_POSITIVE_DOC_BOOTSTRAP_PASS',JSON.stringify({sources:files.length,formulaAppliedByPositiveBrowser:true,externalDeliveryDisabled:true}));
}finally{await db.end();}
