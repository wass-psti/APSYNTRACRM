import {readFileSync,writeFileSync,copyFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const path=fileURLToPath(new URL('../app.js',import.meta.url));
const original=readFileSync(path,'utf8');
const marker='/* MB-ACTIVITY-REV14 */';
if(original.includes(marker)){console.log('Board activity integration already installed.');process.exit(0);}
let source=original;
function once(old,replacement){if(source.split(old).length!==2)throw new Error('Expected source anchor missing or ambiguous. No files changed.');source=source.replace(old,replacement);}
once("import {normalizeBoardActivity,renderBoardActivityResults,boardItemSummary} from './board/presentation/activity-ui.js';", "import {normalizeBoardActivity,renderBoardActivityResults,boardItemSummary,installBoardActivityInteractions} from './board/presentation/activity-ui.js';");
once(' const results=renderBoardActivityResults(boardHistory.rows,boardHistory);',` const openMenu=host.querySelector('[data-mb-activity-menu][open]')?.dataset.mbActivityMenu||'';
 const results=renderBoardActivityResults(boardHistory.rows,{...boardHistory,openMenu});`);
once("   search:'',type:'all',actor:'all',page:0,busy:false,error:''};", "   search:'',type:'all',actor:'all',time:'all',group:'all',column:'all',tab:'activity',groupNames:new Map((state.board.groups||[]).map(g=>[g.id,g.title||g.name||g.id])),page:0,busy:false,error:''};");
once(" modal.className='modal-backdrop board-history-backdrop';\n modal.innerHTML='<section class=\"modal board-history-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"board-activity-title\">'+\n  '<div class=\"modal-head\"><h2 id=\"board-activity-title\">Board activity history</h2>'+",` modal.className='modal-backdrop board-history-backdrop'+(cursorMode?'':' mb-activity-backdrop');
 modal.innerHTML='<section class="modal board-history-modal'+(cursorMode?'':' mb-activity-drawer')+'" role="dialog" aria-modal="true" aria-labelledby="board-activity-title">'+
  '<div class="modal-head"><h2 id="board-activity-title">'+e(state.board.board.name)+' <span>Log</span></h2>'+`);
once("  '<p class=\"muted\">'+(cursorMode?'Signed server-paginated board events. Older pages use a protected audit cursor.':'Read-only signed board events. Filters apply to records retrieved from the authoritative server.')+'</p>'+", "  (cursorMode?'<p class=\"muted\">Signed server-paginated board events. Older pages use a protected audit cursor.</p>':'')+");
once(" redrawBoardHistory();modal.querySelector('[data-dismiss]')?.focus();\n}",` ${marker}
 if(!cursorMode)installBoardActivityInteractions(modal,{getState:()=>boardHistory,authorized:boardHistoryAuthorized,redraw:redrawBoardHistory});
 redrawBoardHistory();modal.querySelector('[data-dismiss]')?.focus();
}`);
// Close an existing activity drawer if a render follows a changed signed session/board.
once('function render(){\n',`function render(){
 if(modal?.querySelector('[data-board-activity-results]')&&!boardHistoryAuthorized(boardHistory)){hideModal();boardHistory=null;}
`);
const backup=path+'.before-board-activity.bak';if(!existsSync(backup))copyFileSync(path,backup);writeFileSync(path,source);console.log('Board activity integration installed. Backup: '+backup);
