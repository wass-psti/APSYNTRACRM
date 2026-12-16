// Local source overlay only. No database, remote, or Git commands.
import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,copyFileSync,rmSync,statSync} from 'node:fs';
import {join,dirname,resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=process.cwd(), release=join(root,'release','r143b'), mode=process.argv[2];
const manifest=JSON.parse(readFileSync(join(release,'manifest.json'),'utf8'));
const hash=x=>createHash('sha256').update(x).digest('hex');
const lf=x=>hash(x.toString('utf8').replace(/\r\n/g,'\n'));
if(!['--check','--apply','--restore'].includes(mode))throw Error('Use --check, --apply, or --restore <backup directory>.');
const paths=Object.keys(manifest.files), extras=Object.keys(manifest.new_files);
if(mode==='--restore'){
 const folder=resolve(process.argv[3]??'');const prefix=resolve(root,'artifacts')+(/[\\/]$/.test(resolve(root,'artifacts'))?'':'/');
 const rel=relative(resolve(root,'artifacts'),folder);if(rel.startsWith('..')||!/^r143b-backup-[^/\\]+$/.test(rel))throw Error('Provide the exact R143B backup directory in artifacts.');
 const b=JSON.parse(readFileSync(join(folder,'backup.json'),'utf8'));if(b.revision!=='R143B')throw Error('Wrong backup');
 for(const f of paths){if(lf(readFileSync(join(root,f)))!==manifest.files[f].after_lf_sha256||hash(readFileSync(join(folder,f)))!==b.original_hashes[f])throw Error('Source or backup changed; no rollback: '+f);}
 for(const f of extras)if(!existsSync(join(root,f))||hash(readFileSync(join(root,f)))!==manifest.new_files[f])throw Error('New test changed; no rollback: '+f);
 for(const f of paths)copyFileSync(join(folder,f),join(root,f));for(const f of extras)rmSync(join(root,f));
 console.log(JSON.stringify({status:'R143B_SOURCE_RESTORED',database_changed:false},null,2));process.exit(0);
}
const before=[],after=[];
for(const f of paths){const current=lf(readFileSync(join(root,f)));const pin=manifest.files[f];const patch=readFileSync(join(release,'frontend-patch',f));if(lf(patch)!==pin.after_lf_sha256)throw Error('Patch corrupted: '+f);if(current===pin.before_lf_sha256)before.push(f);else if(current===pin.after_lf_sha256)after.push(f);else throw Error('Unexpected source change; no write: '+f);}
for(const f of extras){const patch=readFileSync(join(release,'frontend-patch',f));if(hash(patch)!==manifest.new_files[f])throw Error('New test corrupted');if(existsSync(join(root,f))&&hash(readFileSync(join(root,f)))!==manifest.new_files[f])throw Error('Existing test differs; no write: '+f);}
for(const [f,expected] of [['release/r143b/r143b-local-recovery.sql',manifest.sql_sha256],['release/r143b/r143b-smoke.sql',manifest['r143b-smoke.sql_sha256']],['scripts/r143b-signed-browser.mjs',manifest.browser_sha256],['scripts/run-r143b-recovery-windows.mjs',manifest.runner_sha256]])if(hash(readFileSync(join(root,f)))!==expected)throw Error('Package integrity mismatch: '+f);
if(before.length&&after.length)throw Error('Mixed baseline; no write. Inspect earlier overlay.');
for(const f of [...paths,...extras]){const result=spawnSync(process.execPath,['--input-type=module','--check'],{input:readFileSync(join(release,'frontend-patch',f)),encoding:'utf8'});if(result.status!==0)throw Error('Syntax check failed: '+f+' '+result.stderr);}
if(mode==='--check'){console.log(JSON.stringify({status:'R143B_SOURCE_CHECK_PASS',before:before.length,after:after.length,new_tests:extras.length,database_changed:false},null,2));process.exit(0);}
if(after.length===paths.length){for(const f of extras)if(!existsSync(join(root,f)))throw Error('Partial overlay; missing new test.');console.log(JSON.stringify({status:'R143B_ALREADY_APPLIED',database_changed:false},null,2));process.exit(0);}
for(const f of extras)if(existsSync(join(root,f)))throw Error('New test exists before apply; no write: '+f);
mkdirSync(join(root,'artifacts'),{recursive:true});const folder=mkdtempSync(join(root,'artifacts','r143b-backup-'));const original_hashes={};
for(const f of paths){const dest=join(folder,f);mkdirSync(dirname(dest),{recursive:true});copyFileSync(join(root,f),dest);original_hashes[f]=hash(readFileSync(dest));}
writeFileSync(join(folder,'backup.json'),JSON.stringify({revision:'R143B',original_hashes},null,2));
const created=[];try{for(const f of paths){copyFileSync(join(release,'frontend-patch',f),join(root,f));if(lf(readFileSync(join(root,f)))!==manifest.files[f].after_lf_sha256)throw Error('Write mismatch');}for(const f of extras){mkdirSync(dirname(join(root,f)),{recursive:true});writeFileSync(join(root,f),readFileSync(join(release,'frontend-patch',f)),{flag:'wx'});created.push(f);}}catch(e){for(const f of paths)copyFileSync(join(folder,f),join(root,f));for(const f of created)rmSync(join(root,f));throw e;}
console.log(JSON.stringify({status:'R143B_FRONTEND_PATCH_APPLIED',files:paths.length,new_tests:extras.length,backup_directory:folder,database_changed:false,live_qualification_passed:false},null,2));
