// Optional tooltip-only local overlay. No database or network access.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,mkdtempSync,existsSync} from 'node:fs';
import {join,dirname,resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=process.cwd(),release=join(root,'release','r143d'),manifest=JSON.parse(readFileSync(join(release,'diagnostic-manifest.json'),'utf8')),mode=process.argv[2];
const hash=x=>createHash('sha256').update(x).digest('hex'),lf=x=>hash(x.toString('utf8').replace(/\r\n/g,'\n'));
const paths=Object.keys(manifest);
if(!['--check','--apply','--restore'].includes(mode))throw Error('Use --check, --apply, or --restore <backup_directory>');
if(mode==='--restore'){
 const dir=resolve(process.argv[3]||''),rel=relative(join(root,'artifacts'),dir);
 if(!/^r143d-diagnostic-backup-[^/\\]+$/.test(rel))throw Error('Specify the exact R143D backup in artifacts');
 const b=JSON.parse(readFileSync(join(dir,'backup.json'),'utf8'));
 if(b.revision!=='R143D')throw Error('Wrong backup');
 for(const f of paths)if(lf(readFileSync(join(root,f)))!==manifest[f].after_lf_sha256||hash(readFileSync(join(dir,f)))!==b.original_hashes[f]||lf(readFileSync(join(dir,f)))!==manifest[f].before_lf_sha256)throw Error('Unexpected source/backup change; no restore: '+f);
 for(const f of paths)copyFileSync(join(dir,f),join(root,f));
 console.log(JSON.stringify({status:'R143D_DIAGNOSTIC_RESTORED',database_changed:false},null,2));process.exit(0);
}
const states=[];
for(const f of paths){const patch=readFileSync(join(release,'diagnostic-overlay',f)),current=lf(readFileSync(join(root,f))),p=manifest[f];if(lf(patch)!==p.after_lf_sha256)throw Error('Patch checksum mismatch: '+f);if(current!==p.before_lf_sha256&&current!==p.after_lf_sha256)throw Error('Unexpected source version; no write: '+f);states.push(current===p.before_lf_sha256?'before':'after');const test=spawnSync(process.execPath,['--input-type=module','--check'],{input:patch,encoding:'utf8'});if(test.status!==0)throw Error('Syntax check failed: '+f+' '+test.stderr);}
if(new Set(states).size!==1)throw Error('Mixed baseline; no write');
if(mode==='--check'||states[0]==='after'){console.log(JSON.stringify({status:mode==='--check'?'R143D_DIAGNOSTIC_CHECK_PASS':'R143D_DIAGNOSTIC_ALREADY_APPLIED',state:states[0],database_changed:false},null,2));process.exit(0);}
mkdirSync(join(root,'artifacts'),{recursive:true});const dir=mkdtempSync(join(root,'artifacts','r143d-diagnostic-backup-')),original_hashes={};
for(const f of paths){const dest=join(dir,f);mkdirSync(dirname(dest),{recursive:true});copyFileSync(join(root,f),dest);original_hashes[f]=hash(readFileSync(dest));}
writeFileSync(join(dir,'backup.json'),JSON.stringify({revision:'R143D',original_hashes},null,2));
try{for(const f of paths){copyFileSync(join(release,'diagnostic-overlay',f),join(root,f));if(lf(readFileSync(join(root,f)))!==manifest[f].after_lf_sha256)throw Error('Write mismatch '+f);}}catch(e){for(const f of paths)copyFileSync(join(dir,f),join(root,f));throw e;}
console.log(JSON.stringify({status:'R143D_DIAGNOSTIC_APPLIED',files:paths.length,backup_directory:dir,database_changed:false},null,2));
