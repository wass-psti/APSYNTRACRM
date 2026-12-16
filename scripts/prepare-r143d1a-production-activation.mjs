import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const root=process.cwd();
const sha=b=>createHash('sha256').update(b).digest('hex');
const expected={"candidate_sha256":"b04b014f81dd22ccf58349deaf569f674a8c2fa4c4e7164c3ece8c13dda49a3b","version":"20261216010000","final_function_checks":44,"statement_count":137,"baseline_keys":["ledger","tables","routines","foreign_keys","triggers","policies","storage_bucket","aggregate_integrity","candidate_registration_matches","expected_checks"],"before_count":14,"rehearsal_sha256":"e9310779bd0a6412586633510cbf446e4151fd29838520673c7180257d86d311","verify_activation_sha256":"4edddb464916e8e35e3e83f636441ea0c58665201e2bbddc9eb1bacd55dd7310"};
function need(condition,message){if(!condition)throw Error(message);}
function read(path){return JSON.parse(readFileSync(join(root,path),'utf8').replace(/^\uFEFF/,''));}
function exported(path,key){const a=read(path);need(Array.isArray(a)&&a.length===1&&a[0]&&typeof a[0][key]==='object',path+' is not the expected Supabase JSON export');return a[0][key];}
function allTrue(obj,keys){return obj&&keys.every(k=>obj[k]===true);}
function replaceOnce(s,a,b){need(s.split(a).length===2,'Unexpected activation template anchor');return s.replace(a,b);}
try{
 need(sha(readFileSync(join(root,'release/r143d1/r143d1a-smoke.sql')))==='59cce04e018aef6e8a04bef6b2cf4545ebbda026b87b6feed657800e18ace6fc','D1A smoke source changed');
 need(sha(readFileSync(join(root,'scripts/r143d1a-signed-browser.mjs')))==='152be187a1c99afc202299ab60a8f2c39f7b867c32329d09c284dbffc55360c0','D1A browser source changed');
 need(sha(readFileSync(join(root,'scripts/run-r143d1a-compatibility-windows.mjs')))==='3da0b5a9bf21e5b0ac620a2cdb06fa0c2ee5f61ce142d512d72f863143a6560a','D1A runner source changed');
 const backend=read('artifacts/r143d1a-recovery-backend-result.json');
 const browser=read('artifacts/r143d1a-signed-browser-result.json');
 need(backend.revision==='R143D1A'&&backend.status==='PASS'&&backend.stage==='completed'&&backend.production_credentials_used===false&&backend.production_deployment_authorized===false&&allTrue(backend,['atomic_rollback_verified','sql_smoke_passed','ledger_unchanged','search_rank_and_prefix_verified','native_guard_neutrality_verified']),'D1A local SQL gate has not passed');
 need(backend.corrected_search_fixture_verified===true&&backend.smoke_sha256==='59cce04e018aef6e8a04bef6b2cf4545ebbda026b87b6feed657800e18ace6fc'&&JSON.stringify(backend.search_modes)===JSON.stringify(['archive','trash']),'Corrected D1A search fixture evidence missing');
 need(browser.revision==='R143D1A'&&browser.status==='PASS'&&browser.stage==='completed'&&browser.production_credentials_used===false&&browser.production_deployment_authorized===false&&allTrue(browser,['compiled_local_distribution_verified','live_backend_browser_acceptance_verified','ledger_unchanged','r143c_populated_group_lifecycle_verified']),'D1 signed browser gate has not passed');
 need(Array.isArray(browser.d1_global_search_steps)&&browser.d1_global_search_steps.length===2&&['archive','trash'].every(mode=>browser.d1_global_search_steps.some(x=>x.mode===mode&&allTrue(x,['hidden_owner','hidden_viewer','restored_owner','restored_viewer']))),'D1 global search browser evidence incomplete');
 need(allTrue(browser.d1_native_receipt_api,['native_only_actor','upload_allowed','viewer_upload_denied','orphan_cleanup_verified','registered_receipt_bytes_verified','viewer_read_denied']),'D1 actual native-only Storage API gate has not passed');
 const r=exported('artifacts/r143d1-production-rehearsal.json','r143d1_rehearsal_result');
 need(r.revision==='R143D1'&&r.status==='REHEARSAL_PASS_BEFORE_ROLLBACK'&&r.candidate_sha256===expected.candidate_sha256&&r.candidate_version===expected.version&&r.baseline_ledger_count===496&&r.temporary_ledger_count===497&&r.final_function_checks===expected.final_function_checks&&r.candidate_statement_count===expected.statement_count&&r.production_commit_authorized===false&&r.existing_policies_preserved===true,'Production rehearsal evidence is missing or does not match this candidate');
 const rb=exported('artifacts/r143d1-rollback-verification.json','r143d1_rollback_result');
 need(rb.revision==='R143D1'&&rb.status==='ROLLBACK_BASELINE_MATCH'&&rb.production_commit_authorized===false&&allTrue(rb.checks,expected.baseline_keys),'Independent rollback verification failed');
 const before=exported('artifacts/r143d1-before-definitions.json','r143d1_before_definitions');
 need(before.revision==='R143D1'&&before.status==='TARGETED_EXPORT_PASS'&&before.full_backup===false&&before.captured_count===expected.before_count&&Array.isArray(before.functions)&&before.functions.length===expected.before_count&&before.functions.every(x=>x.baseline_match===true),'Targeted pre-activation function export missing');
 const rehearsal=readFileSync(join(root,'R143D1-Production-Rehearsal-ROLLBACK.sql'));
 need(sha(rehearsal)===expected.rehearsal_sha256,'Rehearsal file checksum mismatch');
 need(sha(readFileSync(join(root,'R143D1-Verify-Activation.sql')))===expected.verify_activation_sha256,'Post-activation verifier checksum mismatch');
 const candidate=readFileSync(join(root,'release/r143d1/20261216010000_cp_wm_r143d1_group_recovery.candidate.sql'));
 need(sha(candidate)===expected.candidate_sha256,'Consolidated candidate checksum mismatch');
 if(process.argv.includes('--check')){console.log(JSON.stringify({status:'R143D1_EVIDENCE_GATE_PASS',activation_file_created:false,database_changed:false,backup_independently_verified:false},null,2));process.exit(0);}
 need(process.argv.includes('--approve-production-commit')&&process.argv.includes('--confirm-database-and-storage-backup-verified')&&process.argv.includes('--confirm-maintenance-window'),'Explicit production approval, verified database AND Storage backup, and quiet maintenance window confirmations are required');
 let sql=rehearsal.toString('utf8');
 need(sql.endsWith('ROLLBACK;\n'),'Unexpected final rollback boundary');
 sql=sql.slice(0,-'ROLLBACK;\n'.length)+'COMMIT;\n';
 sql=replaceOnce(sql,'-- R143D1 PRODUCTION REHEARSAL ONLY. Contains transactional DDL and a temporary ledger insertion.','-- R143D1 OPERATOR-APPROVED PRODUCTION ACTIVATION. Executes transactional DDL and registers one migration.');
 sql=replaceOnce(sql,'-- DO NOT select individual statements. No COMMIT exists at top level.','-- Execute the entire batch. COMMIT is final; run the separate read-only post-activation verifier afterward.');
 sql=replaceOnce(sql,"'status','REHEARSAL_PASS_BEFORE_ROLLBACK'","'status','ACTIVATION_CHECKS_PASS_BEFORE_COMMIT'");
 sql=replaceOnce(sql,"'temporary_ledger_count',497","'expected_committed_ledger_count',497");
 sql=replaceOnce(sql,"'production_commit_authorized',false,'rollback_required',true","'production_commit_authorized',true,'rollback_required',false");
 sql=replaceOnce(sql,'AS r143d1_rehearsal_result;','AS r143d1_activation_precommit_result;');
 const out=join(root,'artifacts','R143D1-APPROVED-PRODUCTION-ACTIVATION.sql');
 mkdirSync(join(root,'artifacts'),{recursive:true});need(!existsSync(out),'Activation file already exists; do not overwrite an earlier approval');writeFileSync(out,sql,{encoding:'utf8',flag:'wx'});
 console.log(JSON.stringify({status:'R143D1_ACTIVATION_FILE_PREPARED',output:out,sha256:sha(Buffer.from(sql)),database_changed:false,operator_attested_backup:true,independent_backup_verification:false,manual_execution_required:true},null,2));
}catch(e){console.error('R143D1 HOLD: '+e.message);process.exitCode=1;}
