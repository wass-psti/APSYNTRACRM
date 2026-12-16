import {readFileSync,writeFileSync,copyFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const path=fileURLToPath(new URL('../app.js',import.meta.url));
const original=readFileSync(path,'utf8');
const marker="import {renderBoardTitleInfo} from './board/presentation/board-title-info.js';";
const title='<h1>${e(b.name)}</h1><p>${e(publicBoardDescription(b))}</p></div>';
const oldReplacement="${renderBoardTitleInfo(state.board,{people:normalizeBoardPeople(state.board,{boardId:b.id,workspaceId:b.workspace_id}),context:state.context,canEdit:BOARD_CARD_LIFECYCLE_ENABLED&&state.boardManage===true&&!isProtectedBoard(b)})}<p>${e(publicBoardDescription(b))}</p></div>";
const replacement=oldReplacement.replace('&&!isProtectedBoard(b)})','&&!isProtectedBoard(b),onSave:boardTitleInlineWriter(b,state.context)})');
const helper=`// Board Info inline metadata editor — uses the existing signed lifecycle CAS service.
function boardTitleInlineWriter(board,context){
 const snapshot={...board},actor=context?.user_id,workspace=context?.workspace_id,route=routeSerial;
 const current=()=>auth.isSignedIn&&auth.userId===actor&&state.context?.user_id===actor&&state.context?.workspace_id===workspace&&state.view==='board'&&state.boardId===snapshot.id&&state.board?.board?.id===snapshot.id&&routeSerial===route;
 return async ({name,description})=>{
  if(!current()||!BOARD_CARD_LIFECYCLE_ENABLED||!state.boardManage||isProtectedBoard(snapshot)||state.boardLifecycleBusy)
   throw new ApiError('Board management is unavailable. Refresh and retry.',403);
  state.boardLifecycleBusy=true;
  try{
   const receipt=await boardCardLifecycle.edit(snapshot,{name,description});
   if(!current())return;
   // Only update the verified board after a validated mutation receipt.
   state.board={...state.board,board:{...state.board.board,name,description,updated_at:receipt.updatedAt}};
   try{await refreshBoardCardLists();}catch{if(current())toast('Board saved. The board list could not refresh; reload to reconcile.',true);}
   if(!current())return;
   const reopen=Boolean(root.querySelector('#mb-board-info:popover-open'));
   render();
   if(reopen)root.querySelector('#mb-board-info')?.showPopover();
  }finally{state.boardLifecycleBusy=false;}
 };
}
`;
const before='await refreshBoardCardLists();render();';
const after="await refreshBoardCardLists();\n    if(state.view==='board'&&state.boardId===board.id)await loadBoard(board.id,state.tab);else render();";
let source=original;
const once=(needle,repl)=>{if(source.split(needle).length!==2)throw new Error('Expected source anchor missing or ambiguous. No files changed.');source=source.replace(needle,repl);};
if(!source.includes(marker))once("import {publicBoardDescription} from './board/foundation/public-copy.js';", "import {publicBoardDescription} from './board/foundation/public-copy.js';\n"+marker);
if(!source.includes(replacement))once(source.includes(oldReplacement)?oldReplacement:title,replacement);
if(!source.includes(helper))once('async function authorizeBoardCardAction(id){',helper+'async function authorizeBoardCardAction(id){');
const start=source.indexOf("case 'board-card-edit':{");const end=source.indexOf("case 'board-card-trash':{",start);
if(start<0||end<0)throw new Error('Board edit handler missing. No files changed.');
const block=source.slice(start,end);
if(!block.includes(after)){
 if(block.split(before).length!==2)throw new Error('Board edit refresh anchor missing. No files changed.');
 source=source.slice(0,start)+block.replace(before,after)+source.slice(end);
}
if(source===original){console.log('Board title inline integration already installed.');process.exit(0);}
const backup=path+'.before-board-inline-title.bak';if(!existsSync(backup))copyFileSync(path,backup);
writeFileSync(path,source);console.log('Board title inline integration installed. Backup: '+backup);
