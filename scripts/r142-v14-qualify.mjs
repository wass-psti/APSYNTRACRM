// Offline verification and quarantined candidate collection. Never invokes SQL or network.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname,basename,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=process.cwd(), m=JSON.parse(readFileSync(join(root,'release/r142-v14/manifest.json'),'utf8'));
const out=join(root,'artifacts','r142-v14-qualification');
const hash=x=>createHash('sha256').update(x).digest('hex');
const lf=b=>Buffer.from(b.toString('utf8').replace(/\r\n/g,'\n'),'utf8');
const read=p=>readFileSync(join(root,p));
const record=(p,h,normalize=false)=>{try {const b=read(p),actual=hash(normalize?lf(b):b);return {path:p,expected:h,actual,status:actual===h?'MATCH':'MISMATCH'};}catch{return {path:p,expected:h,status:'MISSING'};}};
const files=[...Object.entries(m.source_lf_sha256).map(([p,h])=>record(p,h,true)),...Object.entries(m.raw_sha256).map(([p,h])=>record(p,h)),...m.candidates.map(x=>record(x.path,x.sha256))];
const reports=Object.entries(m.report_sha256).map(([n,h])=>record('artifacts/'+n,h));
const git=(args)=>spawnSync('git',args,{cwd:root,maxBuffer:32*1024*1024,encoding:null});
const rev=ref=>{const x=git(['rev-parse','--verify',ref]);return x.status===0?x.stdout.toString().trim():null;};
const main=rev('refs/remotes/origin/main'), head=rev('HEAD');
const comparison=Object.entries(m.source_lf_sha256).map(([p,h])=>{if(!main)return {path:p,status:'NO_LOCAL_ORIGIN_MAIN'};const x=git(['show',main+':'+p]);return x.status===0?{path:p,status:hash(lf(x.stdout))===h?'MATCH':'DIFFERS',main_lf_sha256:hash(lf(x.stdout))}:{path:p,status:'ABSENT_AT_MAIN'};});
const names=existsSync(join(root,'supabase/migrations'))?readdirSync(join(root,'supabase/migrations')).filter(x=>/^\d{14}_.+\.sql$/.test(x)).sort():[];
const collisions=names.filter(n=>m.candidates.some(c=>n.slice(0,14)===basename(c.path).slice(0,14)||n.slice(15)===basename(c.path).slice(15)));
const sourceOk=files.every(x=>x.status==='MATCH');
const evidenceOk=reports.every(x=>x.status==='MATCH');
let collected=false;
// New output only. Do not copy into supabase/migrations; do not rename old versions.
if(process.argv.includes('--collect')&&sourceOk&&evidenceOk){
 const dst=join(out,'candidate-sources');mkdirSync(dst,{recursive:true});
 for(const c of m.candidates)writeFileSync(join(dst,c.phase+'--'+basename(c.path)),read(c.path));
 for(const p of Object.keys(m.raw_sha256).filter(p=>p.startsWith('supabase/tests/r142-reconciliation/')))writeFileSync(join(dst,basename(p)),read(p));
 collected=true;
}
let preflight=null;
const opt=process.argv.indexOf('--preflight');
if(opt!==-1){
 const input=process.argv[opt+1];if(!input)throw Error('Provide exported JSON file after --preflight');
 let d=JSON.parse(readFileSync(resolve(input),'utf8').replace(/^\uFEFF/,''));
 if(Array.isArray(d)&&d.length===1)d=d[0];if(d.r142_v14_preflight)d=d.r142_v14_preflight;if(typeof d==='string')d=JSON.parse(d);
 if(d.probe!=='R142-V14-production-preflight-readonly'||d.read_only!==true||!Array.isArray(d.ledger_versions)||!d.ledger_versions.every(v=>typeof v==='string'&&/^\d{14}$/.test(v))||new Set(d.ledger_versions).size!==d.ledger_versions.length||d.ledger_count!==d.ledger_versions.length||!Array.isArray(d.prerequisites)||!Array.isArray(d.candidate_version_or_name_matches))throw Error('Invalid preflight export');
 const versions=[...d.ledger_versions].sort(), digest=hash(versions.join(','));const cp=m.production_checkpoint;
 const expected={'private.wm_board_config_session_active()':['a56f98bfe3c2ac0e74f76eb3f504323f',false], 'private.wm_board_is_protected(uuid)':['bc4f112cc3dc2afc398743c48bdd315e',false], 'public.work_board_access(uuid,text)':['79aa1b9eb09cbb6809e051319be859e4',true]};
 const prereq=Object.entries(expected).map(([signature,[h,auth]])=>{const r=d.prerequisites.find(x=>x.signature===signature);return {signature,matches:r?.present===true&&r.body_lf_md5===h&&r.security_definer===true&&r.anon_execute===false&&r.public_execute===false&&r.authenticated_execute===auth};});
 const logger=d.prerequisites.find(x=>x.signature==='public.work_board_log(uuid,text,text,text,text,jsonb)')?.present===true;
 const descAbsent=d.description_table_present===false&&['public.wm_board_column_description(uuid,uuid,timestamptz,text,text)','public.wm_board_column_descriptions_read(uuid,timestamptz)'].every(s=>d.prerequisites.find(x=>x.signature===s)?.present===false);
 preflight={ledger_count:d.ledger_count,latest:versions.at(-1),ledger_digest:digest,exact_historical_checkpoint:digest===cp.sorted_versions_csv_sha256&&versions.length===cp.count&&versions.at(-1)===cp.latest,prerequisites:prereq,logger_present:logger,description_objects_absent:descAbsent,candidate_registration_matches:d.candidate_version_or_name_matches,full_production_parity_verified:false,manual_dependency_review_required:true};
}
const result={revision:'R142-V14',status:sourceOk&&evidenceOk?'FROZEN_SOURCE_VERIFIED_RELEASE_HOLD':'SOURCE_OR_EVIDENCE_MISMATCH_RELEASE_HOLD',source_verified:sourceOk,prior_evidence_verified:evidenceOk,files,reports,head,local_origin_main:main,main_comparison:comparison,main_freshness_verified:false,local_migration_name_collisions:collisions,candidate_sources_collected:collected,preflight,production_deployment_authorized:false,full_release_acceptance_verified:false};
mkdirSync(out,{recursive:true});writeFileSync(join(out,'qualification-result.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({status:result.status,matched:files.filter(x=>x.status==='MATCH').length,total:files.length,report_matches:reports.filter(x=>x.status==='MATCH').length,collected,preflight,output:'artifacts/r142-v14-qualification/qualification-result.json'},null,2));
if(!sourceOk||!evidenceOk)process.exitCode=1;
