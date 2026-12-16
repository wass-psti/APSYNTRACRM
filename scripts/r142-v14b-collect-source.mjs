// Read-only source collection. No database calls, git changes or migration activation.
import {readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync, mkdtempSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=process.cwd(), artifacts=join(root,'artifacts');
const manifest=JSON.parse(readFileSync(join(root,'release/r142-v14b/handoff-pins.json'),'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=new Map();
const checks=Object.entries(manifest.pins).map(([path,{sha256,mode}])=>{
  const f=join(root,path); if(!existsSync(f)||!statSync(f).isFile())return {path,mode,expected:sha256,actual:null,matches:false};
  const b=readFileSync(f), actual=sha(mode==='lf'?Buffer.from(b.toString('utf8').replace(/\r\n/g,'\n')):b);
  if(actual===sha256)bytes.set(path,b);
  return {path,mode,expected:sha256,actual,matches:actual===sha256};
});
function git(...args){const r=spawnSync('git',args,{cwd:root,encoding:'utf8',timeout:15000,windowsHide:true,maxBuffer:4*1024*1024});return {status:r.status,stdout:(r.stdout??'').trim(),stderr:(r.stderr??'').trim(),error:r.error?.code??null};}
const gitEvidence={dot_git_present:existsSync(join(root,'.git')),version:git('--version'),head:git('rev-parse','HEAD'),origin_main:git('rev-parse','refs/remotes/origin/main'),top_level:git('rev-parse','--show-toplevel'),tracked_status:git('status','--porcelain=v1','--untracked-files=no')};
const migrationDir=join(root,'supabase/migrations');
const inventory=existsSync(migrationDir)?readdirSync(migrationDir).filter(n=>/^\d{14}_.+\.sql$/i.test(n)).sort():[];
const extra=['package.json'];const extras=extra.map(path=>{const f=join(root,path);const b=existsSync(f)?readFileSync(f):null;if(b)bytes.set(path,b);return {path,sha256:b?sha(b):null,present:!!b,baseline_pinned:false};});
const pass=checks.every(x=>x.matches)&&extras.every(x=>x.present);
mkdirSync(artifacts,{recursive:true});
const report={revision:'R142-V14B-source-handoff',status:pass?'SOURCE_HANDOFF_READY_RELEASE_HOLD':'SOURCE_HANDOFF_BLOCKED_RELEASE_HOLD',matched:checks.filter(x=>x.matches).length,total:checks.length,checks,extras,git:gitEvidence,active_migrations:inventory,production_deployment_authorized:false,full_release_acceptance_verified:false,source_directory:null};
if(pass){const out=mkdtempSync(join(artifacts,'r142-v14b-source-handoff-'));report.source_directory=out;
  for(const [path,b] of bytes){const dest=join(out,'source',path);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,b);}
  writeFileSync(join(out,'handoff-result.json'),JSON.stringify(report,null,2)+'\n');
}
writeFileSync(join(artifacts,'r142-v14b-source-handoff-result.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,matched:report.matched,total:report.total,source_directory:report.source_directory,git_head:gitEvidence.head.stdout||null,output:join(artifacts,'r142-v14b-source-handoff-result.json')},null,2));
if(!pass)process.exitCode=1;
