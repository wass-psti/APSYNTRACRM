/** Ephemeral board-table windows: DOM optimization, never an authorization cache.
 * Only full, already-authorized board groups are eligible. No persistence.
 */
import {scheduleBoardGeometry} from './layout-frame.js';
export const BOARD_WINDOW_THRESHOLD=60;
export const BOARD_WINDOW_ROW_HEIGHT=36;
export const BOARD_WINDOW_SIZE=48;
const OVERSCAN=12;
// Rows kept ready beyond the screen before the window moves (CP-PERF-THEME-01).
const MARGIN=4;
let models=new Map();
let mounted=[];
let dispose=null;
let cancelPending=null;
export function boardWindowSlice(total,top=0,viewport=900,rowHeight=BOARD_WINDOW_ROW_HEIGHT){
 if(![36,44,72,108].includes(rowHeight))rowHeight=BOARD_WINDOW_ROW_HEIGHT;
 if(!Number.isSafeInteger(total)||total<0)throw Error('Invalid board window total');
 const start=Math.min(total,Math.max(0,Math.floor(Math.max(0,top)/rowHeight)-OVERSCAN));
 const end=Math.min(total,Math.max(start+BOARD_WINDOW_SIZE,
  Math.ceil((Math.max(0,top)+Math.max(0,viewport))/rowHeight)+OVERSCAN));
 return {start,end:Math.min(total,end),above:start*rowHeight,
  below:Math.max(0,total-Math.min(total,end))*rowHeight};
}
export function registerBoardWindow(groupId,rows,renderRows,colspan,rowHeight=BOARD_WINDOW_ROW_HEIGHT){
 if(rows.length<BOARD_WINDOW_THRESHOLD)return null;
 const model={groupId,rows,filtered:rows,renderRows,colspan,rowHeight,start:-1,end:-1,
  lastQuery:'',searchIndex:rows.map(row=>String(row.search||'').toLocaleLowerCase())};
 models.set(groupId,model);
 return renderWindow(model,0,900);
}
function spacer(height,colspan){
 return height>0?'<tr class="board-virtual-spacer" aria-hidden="true" height="'+height+
  '"><td colspan="'+colspan+'"></td></tr>':'';
}
function renderWindow(model,top,viewport){
 if(model.filtered.length===0){
  model.start=0;model.end=0;
  return '<tr class="board-empty-row"><td colspan="'+model.colspan+'">No matching items</td></tr>';
 }
 const {start,end,above,below}=boardWindowSlice(model.filtered.length,top,viewport,model.rowHeight);
 model.start=start;model.end=end;
 return spacer(above,model.colspan)+model.renderRows(model.filtered.slice(start,end),start)+
  spacer(below,model.colspan);
}
export function resetBoardWindows(){
 dispose?.();dispose=null;
 cancelPending?.();cancelPending=null;mounted=[];models.clear();
}
export function visibleBoardWindowIds(groupId){
 const model=models.get(groupId);
 if(!model)return null;
 return model.filtered.map(row=>row.itemId).filter(Boolean);
}
export function allBoardWindowIds(){
 return [...models.values()].flatMap(model=>model.filtered.map(row=>row.itemId).filter(Boolean));
}
const FOCUSABLE='input:not([disabled]),button:not([disabled]),a[href],select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function replaceWindow(model,tbody,top,viewport){
 const active=document.activeElement;
 const focusedRow=tbody.contains(active)?active.closest('tr[aria-rowindex]'):null;
 const focusedIndex=focusedRow?[...focusedRow.querySelectorAll(FOCUSABLE)].indexOf(active):-1;
 const index=focusedRow?.getAttribute('aria-rowindex');
 tbody.innerHTML=renderWindow(model,top,viewport);
 if(index&&focusedIndex>=0){
  const next=[...tbody.querySelectorAll('tr[aria-rowindex]')]
   .find(row=>row.getAttribute('aria-rowindex')===index);
  next?.querySelectorAll(FOCUSABLE)[focusedIndex]?.focus({preventScroll:true});
 }
}
/** Moves the window by its edges: rows still inside it stay in the page, with their
 * focus and open editors. Rebuilding all of them on each scrolled row made scrolling stutter. */
function slideWindow(model,tbody,view){
 const {start,end}=view,rows=[...tbody.children].filter(row=>row.hasAttribute('aria-rowindex'));
 if(start>=model.end||end<=model.start||rows.length!==model.end-model.start)return false;
 const render=(from,to)=>model.renderRows(model.filtered.slice(from,to),from);
 rows.forEach((row,i)=>{const at=model.start+i;if(at<start||at>=end)row.remove();});
 const kept=rows.filter(row=>row.isConnected);
 if(start<model.start)kept[0].insertAdjacentHTML('beforebegin',render(start,model.start));
 if(end>model.end)kept.at(-1).insertAdjacentHTML('afterend',render(model.end,end));
 const edge=(first,height)=>{
  const node=first?tbody.firstElementChild:tbody.lastElementChild,present=node?.classList.contains('board-virtual-spacer');
  if(!height){if(present)node.remove();}
  else if(present)node.setAttribute('height',String(height));
  else tbody.insertAdjacentHTML(first?'afterbegin':'beforeend',spacer(height,model.colspan));
 };
 edge(true,view.above);edge(false,view.below);
 model.start=start;model.end=end;
 return true;
}
/** The rows on screen, and a few more either way, are already in the page. */
function covered(model,top,viewport){
 const first=Math.floor(Math.max(0,top)/model.rowHeight),last=Math.ceil((Math.max(0,top)+Math.max(0,viewport))/model.rowHeight);
 return model.start<=Math.max(0,Math.min(first,model.filtered.length)-MARGIN)&&model.end>=Math.min(model.filtered.length,last+MARGIN);
}
function measureTable(model,table,{force=false,resetView=false}={}){
 const tbody=table.tBodies[0];if(!tbody)return null;
 const top=resetView?0:-tbody.getBoundingClientRect().top;
 const viewport=window.innerHeight||900;
 const view=boardWindowSlice(model.filtered.length,top,viewport,model.rowHeight);
 if(!force&&(covered(model,top,viewport)||view.start===model.start&&view.end===model.end))return null;
 const focus=document.activeElement;
 if(focus&&tbody.contains(focus)&&focus.matches('input:not([type="checkbox"]),textarea,select,[contenteditable="true"]'))return null;
 return ()=>{
  if(!table.isConnected||table.tBodies[0]!==tbody)return false;
  if(force||!slideWindow(model,tbody,view))replaceWindow(model,tbody,top,viewport);
  return true;
 };
}
function updateTable(model,table,options){
 return measureTable(model,table,options)?.()||false;
}
function keyboardAdvance(event){
 if(event.key!=='Tab'||event.defaultPrevented)return;
 const table=event.target?.closest?.('table[data-board-virtual]');
 const model=table&&models.get(table.dataset.groupId);
 const tbody=table?.tBodies[0];
 const row=event.target?.closest?.('tr[aria-rowindex]');
 if(!model||!tbody||!row||!tbody.contains(row))return;
 const rows=[...tbody.querySelectorAll('tr[aria-rowindex]')];
 const last=event.shiftKey?rows[0]:rows.at(-1);
 if(row!==last)return;
 const controls=[...row.querySelectorAll(FOCUSABLE)];
 const boundary=event.shiftKey?controls[0]:controls.at(-1);
 if(event.target!==boundary)return;
 const nextIndex=event.shiftKey?model.start-1:model.end;
 if(nextIndex<0||nextIndex>=model.filtered.length)return;
 event.preventDefault();
 // Keep the next record in the center of the rendered window; normal Tab
 // navigation within each visible row remains native and unmodified.
 const start=Math.max(0,nextIndex-Math.floor(BOARD_WINDOW_SIZE/2));
 const end=Math.min(model.filtered.length,start+BOARD_WINDOW_SIZE);
 model.start=start;model.end=end;
 tbody.innerHTML=spacer(start*model.rowHeight,model.colspan)+
  model.renderRows(model.filtered.slice(start,end),start)+
  spacer((model.filtered.length-end)*model.rowHeight,model.colspan);
 const target=[...tbody.querySelectorAll('tr[aria-rowindex]')]
  .find(next=>Number(next.getAttribute('aria-rowindex'))===nextIndex+2);
 const nextControls=target?[...target.querySelectorAll(FOCUSABLE)]:[];
 (event.shiftKey?nextControls.at(-1):nextControls[0])?.focus({preventScroll:true});
 target?.scrollIntoView({block:'nearest',inline:'nearest'});
 return true;
}
export function mountBoardWindows(root,onUpdate=()=>{}){
 if(models.size===0)return;
 dispose?.();dispose=null;
 cancelPending?.();cancelPending=null;
 mounted=[...root.querySelectorAll('table[data-board-virtual]')]
  .map(table=>({table,model:models.get(table.dataset.groupId)}))
  .filter(pair=>pair.model);
 let initial=true;
 const measure=()=>{
  const writes=mounted.filter(({table})=>table.isConnected)
   .map(({table,model})=>measureTable(model,table)).filter(Boolean);
  return ()=>{
   let changed=initial;initial=false;
   for(const write of writes)if(write())changed=true;
   if(changed)onUpdate();
  };
 };
 const onKeydown=event=>{if(keyboardAdvance(event))onUpdate();};
 const schedule=()=>{
  cancelPending=scheduleBoardGeometry(window,root,measure);
 };
 window.addEventListener('scroll',schedule,{passive:true});
 root.addEventListener('keydown',onKeydown);
 root.addEventListener('focusout',schedule);
 window.addEventListener('resize',schedule,{passive:true});
 dispose=()=>{
  cancelPending?.();cancelPending=null;
  window.removeEventListener('scroll',schedule);
  root.removeEventListener('keydown',onKeydown);
  root.removeEventListener('focusout',schedule);
  window.removeEventListener('resize',schedule);
 };
 schedule();
}
export function filterBoardWindows(query=''){
 const needle=String(query).toLocaleLowerCase().trim();
 for(const {table,model} of mounted){
  // A repeated query is a no-op: preserve DOM focus/selection and avoid a
  // second full tbody reconstruction during initial board rendering.
  if(model.lastQuery===needle)continue;
  model.lastQuery=needle;
  model.filtered=needle?model.rows.filter((row,index)=>
   model.searchIndex[index].includes(needle)):model.rows;
  table.setAttribute('aria-rowcount',String(model.filtered.length+1));
  updateTable(model,table,{force:true,resetView:true});
 }
 return [...models.values()].reduce((sum,model)=>sum+model.filtered.length,0);
}
