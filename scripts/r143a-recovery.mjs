// R143A: narrow signed-context patch and optional source collection. No DB or network access.
import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,readdirSync,statSync} from 'node:fs';
import {join,resolve,relative,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=process.cwd(), mode=process.argv[2];
if(!['--apply','--collect','--apply-and-collect'].includes(mode))throw Error('Use --apply, --collect or --apply-and-collect from APSYNTRACRM-main.');
const app=join(root,'frontend/app.js'), data=join(root,'frontend/data.js');
const digest=b=>createHash('sha256').update(b).digest('hex');
const lf=s=>s.replace(/\r\n/g,'\n');
const prior='e071aebde426d56efffc98457c6923a315c6e50f23a5fd37dbe0b66b330fb240';
const dataPin='be0b86f0e9f439434b5df7b48ec465cfcef04c9a035c0ca02014e55e0c1bfc28';
const before='assertCurrent();const [actor,ctx]=await Promise.all([auth.getVerifiedUser(),db.context()]);assertCurrent();';
const after='assertCurrent();const [actor,ctx]=await Promise.all([auth.getVerifiedUser(),db.context({expectedWorkspaceId:origin.workspaceId})]);assertCurrent();';
const start='function configureBoardRecoveryHosts(){';
const end='configureBoardArchiveHistory(document,async filter=>{';
const original=readFileSync(app,'utf8'), normalized=lf(original);
if(!existsSync(join(root,'frontend/board/presentation/group-menu.js')))throw Error('Not the R142 local source directory');
const a=original.indexOf(start), b=original.indexOf(end,a);if(a<0||b<a)throw Error('Recovery host anchors not found; no patch applied');
const section=original.slice(a,b);
let status='COLLECTION_ONLY',backup=null;
if(mode!=='--collect'){
 if(digest(lf(readFileSync(data,'utf8')))!==dataPin)throw Error('data.js differs from verified R142 baseline; scoped retry contract must be reviewed before patching');
 if(section.includes(after))status='ALREADY_PATCHED';
 else {
  if(digest(normalized)!==prior||section.split(before).length!==2)throw Error('app.js differs from the verified V13F baseline; no changes made. Run --collect instead.');
  const patched=original.slice(0,a)+section.replace(before,after)+original.slice(b);
  mkdirSync(join(root,'artifacts'),{recursive:true});
  const folder=mkdtempSync(join(root,'artifacts','r143a-backup-'));
  backup=join(folder,'app.js');writeFileSync(backup,original,{flag:'wx'});
  const check=join(folder,'app.syntax-check.mjs');writeFileSync(check,patched,{flag:'wx'});
  const result=spawnSync(process.execPath,['--check',check],{encoding:'utf8'});
  if(result.status!==0)throw Error('Syntax check failed; app.js untouched: '+result.stderr);
  writeFileSync(app,patched);status='SCOPED_CONTEXT_PATCH_APPLIED';
 }
}
const report={revision:'R143A',status,backup,app_sha256:digest(readFileSync(app)),database_changed:false,group_lifecycle_implemented:false,archive_rpc_installed:false};
if(mode!=='--apply'){
 mkdirSync(join(root,'artifacts'),{recursive:true});
 const out=mkdtempSync(join(root,'artifacts','r143a-source-evidence-'));
 const included=[],missing=[];
 function copy(p){const file=join(root,p);if(!existsSync(file)||!statSync(file).isFile()){missing.push(p);return;}const bytes=readFileSync(file);const dest=join(out,p);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,bytes,{flag:'wx'});included.push({path:p,sha256:digest(bytes),bytes:bytes.length});}
 function walk(dir,select){if(!existsSync(join(root,dir)))return;for(const d of readdirSync(join(root,dir),{withFileTypes:true})){const p=dir+'/'+d.name;if(d.isDirectory())walk(p,select);else if(d.isFile()&&select(p))copy(p);}}
 for(const p of ['frontend/app.js','frontend/data.js','frontend/board/presentation/board-archive-history.js','frontend/board/services/recovery-history.js','supabase/migration-source-manifest.json'])copy(p);
 walk('frontend/board',p=>/\.(js|mjs|css)$/.test(p)&&!included.some(f=>f.path===p));
 const match=/\b(?:wm_board_recovery_history|wm_board_group_cas|wm_group_operation_v1|wm_group_ops_board_v1|wm_list_boards|wm_get_board_shell|wm_get_board_items_page|wm_add_board_item|wm_archive_board_item|wm_set_board_item_archived|wm_board_bulk_mutate|wm_board_is_protected|wm_board_config_session_active|wm_board_item_id_read|wm_board_group_view_state)\b/i;
 for(const dir of ['supabase/migrations','supabase/migration-candidates','supabase/migrations-applied-only','supabase/applied-only','release/r142-v14a/staged-migrations'])walk(dir,p=>p.endsWith('.sql')&&match.test(readFileSync(join(root,p),'utf8')));
 report.source_directory=out;report.files=included;report.missing=missing;
 writeFileSync(join(out,'r143a-source-report.json'),JSON.stringify(report,null,2));
}
console.log(JSON.stringify(report,null,2));
