// Read-only local check: verifies actual ESM linkage, not just installer markers.
import {readFileSync} from 'node:fs';
const expected = {
 './presentation/activity-ui.js':['normalizeBoardActivity','renderBoardActivityResults','boardItemSummary','installBoardActivityInteractions'],
 './presentation/activity-export.js':['boardActivityXlsx'],
 './presentation/board-title-info.js':['renderBoardTitleInfo'],
 './presentation/board-options.js':['renderBoardOptions'],
 './presentation/board-discussion.js':['renderBoardDiscussion','openBoardDiscussion'],
};
let failed=false;
for (const [path,names] of Object.entries(expected)) {
 try {
  const module=await import(path);
  for (const name of names) {
   if(typeof module[name]!=='function') throw new Error(`Missing function export: ${name}`);
   console.log(`OK ${name} (${path})`);
  }
 } catch (error) {failed=true;console.error(`FAIL ${path}: ${error.message}`);}
}
try {
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 for(const [label,marker] of [['Activity','/* MB-ACTIVITY-REV14 */'],['Title','onSave:boardTitleInlineWriter(b,state.context)'],['Options','const boardToolbarMore = renderBoardOptions(']]) {
  if(!app.includes(marker)){failed=true;console.error(`FAIL ${label} integration marker missing. Run its installer.`);}
  else console.log(`OK ${label} integration marker`);
 }
} catch(error){failed=true;console.error(`FAIL app.js: ${error.message}`);}
if(failed){console.error('Board installation check failed. Do not start Vite until corrected.');process.exitCode=1;}
else console.log('PASS: Board module exports and integration markers verified.');
