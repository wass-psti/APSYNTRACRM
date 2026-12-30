/** CP-BOARD-VIEWS-12: the subitem table under a row.
 * Changes show at once and are stored in order. The server's reply is always the
 * state that stays on screen; nothing is kept in the browser.
 */
import {itemIcon,bindItemDrawerWidth,itemMenuPosition} from './item-experience.js';
import {icon} from './essential-popup.js';
import {teamBoardRowDetailIcon,teamBoardIcon} from './team-board-controls.js';
import {avatarImageMarkup} from '../../profile-avatar.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SUBITEM_STATUSES={stuck:'Stuck',working:'Working on it',done:'Done',none:''};
export const SUBITEM_COLUMN_TYPES=[['text','Text','type'],['number','Number','hash'],['status','Status','rows-3'],['date','Date','calendar'],['people','People','user-round'],['checkbox','Checkbox','square-check']];
const LEGACY_COLUMNS=[{key:'owner',name:'Owner',data_type:'people'},{key:'status',name:'Status',data_type:'status'},{key:'date',name:'Date',data_type:'date'}];
const WIDTHS={people:100,status:136,date:140,text:160,number:110,checkbox:100};
const types=new Set(SUBITEM_COLUMN_TYPES.map(([k])=>k));
const isDate=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v);
export function readSubitemColumns(value){
 if(value==null)return LEGACY_COLUMNS;
 if(!Array.isArray(value)||value.length>20||value.some(c=>typeof c?.key!=='string'||typeof c.name!=='string'||!types.has(c.data_type)))throw Error('Subitem columns could not be verified.');
 return value.map(({key,name,data_type})=>({key,name,data_type}));
}
export function validateSubitems(value,boardId,parentId){
 if(value?.board_id!==boardId||value.parent_id!==parentId||typeof value.editable!=='boolean'||!Array.isArray(value.items)||value.items.length>200)throw Error('Subitem response could not be verified.');
 const seen=new Set();for(const r of value.items){if(!uuid.test(r?.id)||r.parent_id!==parentId||seen.has(r.id)||typeof r.title!=='string'||!r.title.trim()||r.title.length>240||!Object.hasOwn(SUBITEM_STATUSES,r.status)||typeof r.updated_at!=='string'||!Number.isFinite(Date.parse(r.updated_at))||r.archived_at!=null||(r.owner_id!=null&&!uuid.test(r.owner_id))||(r.due_date!=null&&!isDate(r.due_date)))throw Error('Subitem response could not be verified.');seen.add(r.id);}
 return {...value,columns:readSubitemColumns(value.columns),items:value.items.map(r=>({...r,cells:r.cells&&typeof r.cells==='object'?r.cells:{},update_count:Number(r.update_count)||0}))};
}
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const dateLabel=s=>s?new Date(s+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',...(s.slice(0,4)!==today().slice(0,4)?{year:'numeric'}:{})}):'';
const initials=name=>String(name||'').split(/\s+/).map(s=>s[0]).slice(0,2).join('');
const avatar=p=>p?avatarImageMarkup(initials(p.name),{path:p.avatarPath,userId:p.avatarPath?p.id:null}):icon('circle-user-round',24,'r135-nobody');
const button=(action,content,label,disabled=false,extra='')=>`<button type="button" data-r135-action="${action}" aria-label="${esc(label)}"${disabled?' disabled':''} ${extra}>${content}</button>`;
/** One subitem's value for a column, from the fixed fields or the extra cells. */
export function subitemValue(row,column){
 if(column.key==='owner')return row.owner_id??null;
 if(column.key==='status')return row.status==='none'?null:row.status;
 if(column.key==='date')return row.due_date??null;
 return row.cells?.[column.key]??null;
}
export function subitemPatch(column,value){
 if(column.key==='owner')return {owner_id:value};
 if(column.key==='status')return {status:value??'none'};
 if(column.key==='date')return {due_date:value,due_time:null};
 return {cells:{[column.key]:value}};
}
const applyPatch=(row,patch)=>({...row,...patch,cells:{...row.cells,...Object.fromEntries(Object.entries(patch.cells||{}))}});
function cellMarkup(row,column,people,editable){
 const value=subitemValue(row,column),type=column.data_type,label=column.name+' of '+row.title,off=!editable||row.pending,data=`data-r135-column="${esc(column.key)}" class="r135-cell"`;
 if(type==='status'){const key=value||'none';return `<span role="cell" class="r135-status-${key}">${button('status',esc(SUBITEM_STATUSES[key]),label,off,data)}</span>`;}
 if(type==='people')return `<span role="cell">${button('people',`<span class="r135-avatar">${avatar(people.get(value))}</span>`,label+(people.get(value)?': '+people.get(value).name:''),off,data)}</span>`;
 if(type==='date')return `<span role="cell">${button('date',value?esc(dateLabel(value)):editable?'<span class="r135-date-empty">'+icon('plus',12)+icon('calendar',16)+'</span>':'',label,off,data)}</span>`;
 if(type==='checkbox')return `<span role="cell">${button('checkbox',value===true?icon('check',18,'r135-tick'):'',label,off,data+` role="checkbox" aria-checked="${value===true}"`)}</span>`;
 return `<span role="cell">${button('text','<span class="r135-text">'+esc(value===null?'':type==='number'?Number(value).toLocaleString('en-US',{maximumFractionDigits:10}):value)+'</span>',label,off,data)}</span>`;
}
export function subitemPanelMarkup(rows,people=[],editable=false,{columns=LEGACY_COLUMNS,manage=false,extended=true,selected=new Set()}={}){
 const names=new Map(people.map(p=>[p.id,p])),visible=rows.filter(r=>!r.pending),picked=visible.filter(r=>selected.has(r.id)).length;
 return (picked&&editable?`<div class="r135-selection" role="toolbar" aria-label="Selected subitems"><strong>${picked} selected</strong>${extended?button('selected-duplicate',icon('copy',15)+'Duplicate','Duplicate selected subitems'):''}${button('selected-delete',icon('trash-2',15)+'Delete','Delete selected subitems')}${button('selected-clear',icon('x',15),'Clear selection')}</div>`:'')+
 `<div class="r135-grid" role="table" aria-label="Subitems"><div class="r135-grid-head r135-grid-row" role="row"><span role="columnheader"><input type="checkbox" data-r135-all aria-label="Select all subitems" ${visible.length?'':'disabled'}${picked&&picked===visible.length?' checked':''}></span><span role="columnheader" class="r135-name-head">Subitem</span>${columns.map(c=>`<span role="columnheader" data-r135-head="${esc(c.key)}"><span class="r135-head-title">${esc(c.name)}</span>${manage&&extended?button('column-menu',icon('ellipsis',16),'Options for the '+c.name+' column',false,`class="r135-head-more" aria-haspopup="menu" data-r135-column="${esc(c.key)}"`):''}</span>`).join('')}<span role="columnheader">${manage&&extended?button('column-add',icon('plus',18),'Add a subitem column',false,'aria-haspopup="menu" data-aps-board-tip="Add column"'):''}</span></div>${rows.map(r=>`<div role="row" class="r135-grid-row r135-record${r.pending?' is-pending':''}" data-r135-id="${esc(r.id)}"><span role="cell"><input type="checkbox" data-r135-check aria-label="Select ${esc(r.title)}"${r.pending?' disabled':selected.has(r.id)?' checked':''}></span><span class="r135-name-cell" role="cell">${r.pending?'':button('menu',itemIcon('dots'),'Options for '+r.title,false,'class="r135-menu-trigger" aria-haspopup="menu"')}${button('title','<span>'+esc(r.title)+'</span>','Rename '+r.title,!editable||r.pending,'class="r135-name"')}${extended?button('open',teamBoardRowDetailIcon()+(r.update_count?`<span class="bu-row-count">${r.update_count>99?'99+':r.update_count}</span>`:''),r.update_count?r.title+', '+r.update_count+(r.update_count===1?' update':' updates'):'Write an update on '+r.title,!!r.pending,`class="r135-updates board-item-open${r.update_count?' has-updates':''}" data-aps-board-tip="${r.update_count?r.update_count+(r.update_count===1?' update':' updates'):'Write a new update'}" data-aps-board-tip-side="top"`):''}</span>${columns.map(c=>cellMarkup(r,c,names,editable)).join('')}<span role="cell"></span></div>`).join('')}${editable?`<div class="r135-grid-row r135-add" role="row"><span role="cell"><input type="checkbox" disabled tabindex="-1" aria-hidden="true"></span><span role="cell" class="r135-add-cell"><form data-r135-add data-aps-input-native><input name="title" placeholder="+ Add subitem" aria-label="Add subitem" maxlength="240" autocomplete="off" enterkeyhint="done"><p class="r135-hint">Press <strong>Enter</strong> to add another subitem</p></form></span>${columns.map(()=>'<span></span>').join('')}<span></span></div>`:''}</div>`;
}
export function monthDays(year,month){const offset=(new Date(year,month,1).getDay()+6)%7;return Array.from({length:42},(_,i)=>{const d=new Date(year,month,1-offset+i);return {day:d.getDate(),date:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,current:d.getMonth()===month};});}
const menuRow=(k,l,i,enabled=true)=>button(k,(i?icon(i,16):'')+'<span>'+esc(l)+'</span>',l,!enabled,'role="menuitem"');
export function subitemMenuMarkup({editable,remove,extended}){return (extended?menuRow('open','Open updates','message-circle'):'')+menuRow('title','Rename','pencil',editable)+(extended?menuRow('duplicate','Duplicate','copy',editable):'')+'<hr>'+menuRow('delete','Delete','trash-2',remove);}
const missing=error=>error?.code==='PGRST202'||error?.status===404;

export function mountSubitems({root,parentId,scope,getScope,api,openDrawer,mountAvatars,onCount=()=>{},onUndo=()=>{},onError=()=>{},onDispose=()=>{},onChanged=()=>{}}){
 const boardId=scope.boardId,doc=root.ownerDocument,win=doc.defaultView;
 const host=doc.createElement('tr');host.className='r135-host';host.dataset.r135Host=parentId;
 host.innerHTML='<td><div class="r135-panel" data-aps-dark-skip data-aps-input-native data-aps-search-native><p role="status">Loading subitems…</p></div></td>';
 const panel=host.querySelector('.r135-panel');
 let model=null,extended=true,closed=false,popup=null,popupAbort=null,editor=null,held=null,tail=Promise.resolve(),seq=0,error='';
 let operations=[];const selected=new Set();
 const same=()=>{const now=getScope(parentId);return now&&now.boardId===boardId&&now.userId===scope.userId&&now.workspaceId===scope.workspaceId?now:null;};
 const active=()=>!closed&&!!same();
 const allowed=()=>active()&&model?.editable===true&&same().editable===true;
 const manage=()=>same()?.manage===true;
 const rows=()=>operations.reduce((list,op)=>op.apply(list),model?.items||[]);
 const rowOf=id=>rows().find(r=>r.id===id);
 const parent=()=>[...root.querySelectorAll('tr[data-bulk-row]')].find(r=>r.dataset.bulkRow===parentId);
 const closePopup=()=>{popupAbort?.abort();popupAbort=null;popup?.remove();popup=null;};
 const mark=open=>{const trigger=parent()?.querySelector('[data-r135-toggle]');if(!trigger)return;trigger.setAttribute('aria-expanded',String(open));const label=open?'Collapse subitems':'Expand subitems';trigger.setAttribute('aria-label',label);trigger.dataset.apsBoardTip=label;};
 /** The board redraws its rows; the panel and anything typed in it moves to the new row. */
 const attach=()=>{if(closed)return;if(!same()){close();return;}const row=parent();if(!row){host.remove();return;}if(host.previousElementSibling!==row){const field=host.contains(doc.activeElement)?doc.activeElement:held;held=null;row.after(host);if(field?.isConnected&&field!==doc.activeElement){const at=field.selectionStart;field.focus({preventScroll:true});if(at!=null)field.setSelectionRange(at,at);}}host.firstElementChild.colSpan=row.cells.length;mark(true);};
 const close=()=>{if(closed)return;const add=panel.querySelector('[data-r135-add] input');if(add?.value.trim())submit(add);closed=true;closePopup();host.remove();mark(false);onDispose();};
 const paint=()=>{
  if(closed||!model||editor)return;const now=same();if(!now)return;
  const add=panel.querySelector('[data-r135-add] input'),typed=add?.value||'',focused=add&&doc.activeElement===add,caret=focused?add.selectionStart:0;
  const spot=!focused&&panel.contains(doc.activeElement)?doc.activeElement.closest('[data-r135-action]'):null,from=spot&&{id:spot.closest('[data-r135-id]')?.dataset.r135Id,action:spot.dataset.r135Action,column:spot.dataset.r135Column};
  const list=rows();for(const id of [...selected])if(!list.some(r=>r.id===id))selected.delete(id);
  panel.innerHTML=(error?`<p role="alert" class="r135-error">${icon('triangle-alert',15)}${esc(error)}</p>`:'')+subitemPanelMarkup(list,now.people,allowed(),{columns:model.columns,manage:manage(),extended,selected});
  const track=['var(--r135-gutter)','40px','var(--r135-name)',...model.columns.map(c=>(WIDTHS[c.data_type]||140)+'px'),'minmax(48px,1fr)'].join(' ');
  for(const line of panel.querySelectorAll('.r135-grid-row'))line.style.gridTemplateColumns=track;
  panel.style.minWidth=332+48+model.columns.reduce((n,c)=>n+(WIDTHS[c.data_type]||140),0)+'px';
  const all=panel.querySelector('[data-r135-all]'),n=list.filter(r=>selected.has(r.id)).length;if(all)all.indeterminate=n>0&&n<list.filter(r=>!r.pending).length;
  const next=panel.querySelector('[data-r135-add] input');if(next){next.value=typed;if(focused){next.focus({preventScroll:true});next.setSelectionRange(caret,caret);}}
  if(from?.id)panel.querySelector(`[data-r135-id="${CSS.escape(from.id)}"] [data-r135-action="${from.action}"]${from.column?`[data-r135-column="${CSS.escape(from.column)}"]`:''}`)?.focus({preventScroll:true});
  onCount(parentId,list.length);mountAvatars?.(panel);
 };
 const accept=value=>{model=validateSubitems(value,boardId,parentId);};
 const read=async()=>{
  const args={p_board_id:boardId,p_parent_id:parentId};
  if(extended)try{return await api.rpc('wm_board_subitems_read_v2',args);}catch(e){if(!missing(e))throw e;extended=false;}
  return api.rpc('wm_board_subitems_read_v1',args);
 };
 const load=async()=>{try{const value=await read();if(!active())return;accept(value);paint();}catch{if(active()&&!model)panel.innerHTML='<p role="alert" class="r135-error">'+icon('triangle-alert',15)+'Subitems could not be loaded. <button type="button" data-r135-action="reload">Try again</button></p>';}};
 /** Queue one change: show it now, store it after the changes before it. */
 const enqueue=({apply,run,failure})=>{
  const op={apply};operations=[...operations,op];error='';paint();
  const job=tail.then(async()=>{
   // Collapsing the panel never drops a change that is still waiting its turn.
   try{const value=await run();if(value)accept(value);return true;}
   catch(e){{error=(failure||'The change was not saved.')+' '+(e?.code==='40001'?'Someone else changed this subitem. The latest values are shown.':e?.message||'');onError(e);const fresh=await read().catch(()=>null);if(fresh)accept(fresh);}return false;}
  }).catch(()=>false).then(ok=>{operations=operations.filter(x=>x!==op);if(active())paint();else if(model)onCount(parentId,rows().length);if(ok)onChanged();return ok;});
  tail=job;return job;
 };
 const mutate=(action,id,patch={})=>{const row=model.items.find(r=>r.id===id),legacy=!extended;return api.rpc(legacy?'wm_board_subitems_mutate_v1':'wm_board_subitems_mutate_v2',{p_board_id:boardId,p_parent_id:parentId,p_action:legacy&&action==='delete'?'archive':action,p_id:id??null,p_expected_updated_at:['update','delete'].includes(action)?row?.updated_at??null:null,p_patch:patch},{retryUnauthorized:false});};
 const create=title=>{if(!allowed()||rows().length>=200){if(allowed()){error='An item can hold at most 200 subitems.';paint();}return;}const ghost={id:'new-'+(++seq),parent_id:parentId,title,status:'none',owner_id:null,due_date:null,cells:{},update_count:0,pending:true};return enqueue({apply:list=>[...list,ghost],run:()=>mutate('create',null,{title}),failure:'“'+title+'” was not added.'});};
 const update=(id,patch)=>allowed()?enqueue({apply:list=>list.map(r=>r.id===id?applyPatch(r,patch):r),run:()=>mutate('update',id,patch)}):Promise.resolve(false);
 const duplicate=id=>{const row=rowOf(id);if(!row||!allowed())return;const ghost={...row,id:'new-'+(++seq),title:row.title.slice(0,233)+' (copy)',update_count:0,pending:true};return enqueue({apply:list=>[...list,ghost],run:()=>mutate('duplicate',id)});};
 const canRemove=row=>allowed()&&(row.created_by===scope.userId||manage());
 const remove=async ids=>{
  const list=ids.map(rowOf).filter(r=>r&&canRemove(r));if(!list.length){error='You can delete only the subitems you added.';paint();return;}
  const done=await Promise.all(list.map(row=>enqueue({apply:all=>all.filter(r=>r.id!==row.id),run:()=>mutate('delete',row.id)}))),gone=list.filter((_,i)=>done[i]);
  if(gone.length)onUndo(gone.length===1?'Subitem deleted':gone.length+' subitems deleted',extended?async()=>{for(const row of gone)await enqueue({apply:all=>all,run:()=>mutate('restore',row.id),failure:'“'+row.title+'” was not restored.'});}:null);
 };
 const columns=(action,key,patch={},failure)=>enqueue({apply:list=>list,failure,run:async()=>{const receipt=await api.rpc('wm_board_subitem_columns_mutate_v1',{p_board_id:boardId,p_action:action,p_key:key,p_patch:patch},{retryUnauthorized:false});if(receipt?.board_id!==boardId)throw Error('The column change could not be verified.');addedColumn=action==='add'?receipt.key:null;onColumns();return read();}});
 let addedColumn=null;const onColumns=()=>root.dispatchEvent(new win.CustomEvent('r135-columns',{detail:{parentId}}));
 const show=(anchor,html,kind,label)=>{closePopup();if(!active())return null;const node=popup=doc.createElement('div');popup.className='r135-popover r135-'+kind;popup.setAttribute('popover','manual');popup.setAttribute('role',kind==='menu'?'menu':'dialog');popup.setAttribute('aria-label',label);popup.setAttribute('data-aps-input-native','');popup.setAttribute('data-aps-search-native','');popup.innerHTML=html;doc.body.append(popup);try{popup.showPopover();}catch{closePopup();return null;}
  const key={id:anchor.closest('[data-r135-id]')?.dataset.r135Id,action:anchor.dataset.r135Action,column:anchor.dataset.r135Column};
  const place=()=>{if(anchor.isConnected&&popup===node){const p=itemMenuPosition(anchor.getBoundingClientRect(),{width:node.offsetWidth,height:node.offsetHeight},{width:win.innerWidth,height:win.innerHeight});node.style.left=p.left+'px';node.style.top=p.top+'px';}};place();
  popupAbort=new AbortController();const signal=popupAbort.signal;doc.addEventListener('pointerdown',e=>{if(!popup?.contains(e.target)&&!anchor.contains(e.target))closePopup();},{capture:true,signal});
  doc.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closePopup();(anchor.isConnected?anchor:panel.querySelector(`[data-r135-id="${CSS.escape(key.id||'')}"] [data-r135-action="${key.action}"]`))?.focus();}},{capture:true,signal});
  doc.addEventListener('scroll',e=>{if(!popup?.contains(e.target))closePopup();},{capture:true,signal});win.addEventListener('resize',closePopup,{signal});return {node:popup,place};};
 /** Swap a cell or title for a field. Enter and leaving it save; Escape keeps the old value. */
 const edit=(anchor,{value,label,type='text',maxLength=240,save})=>{
  if(editor)return;const input=doc.createElement('input');input.className='r135-title-edit';input.type=type==='number'?'text':type;if(type==='number')input.inputMode='decimal';input.maxLength=maxLength;input.value=value;input.setAttribute('aria-label',label);
  editor=input;anchor.replaceWith(input);input.focus();input.select();let done=false;
  const finish=store=>{if(done)return;const next=input.value.trim();if(store&&next!==value){const problem=save(next);if(problem){input.setCustomValidity(problem);input.reportValidity();return;}}done=true;editor=null;paint();};
  input.addEventListener('input',()=>input.setCustomValidity(''));
  input.addEventListener('blur',()=>win.setTimeout(()=>{if(!done&&doc.activeElement!==input){if(input.isConnected)finish(true);if(!done){done=true;editor=null;paint();}}},0));
  input.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(e.key==='Enter');}});
 };
 const editTitle=(anchor,row)=>edit(anchor,{value:row.title,label:'Subitem name',save:title=>{if(title)void update(row.id,{title});}});
 const editText=(anchor,row,column)=>{const number=column.data_type==='number',value=subitemValue(row,column);edit(anchor,{value:value===null?'':String(value),label:column.name,type:number?'number':'text',maxLength:number?30:2000,save:text=>{const next=!text?null:number?Number(text.replace(/,/g,'')):text;if(number&&next!==null&&!Number.isFinite(next))return 'Enter a number.';void update(row.id,subitemPatch(column,next));}});};
 const pickStatus=(anchor,row,column)=>{const p=show(anchor,Object.entries(SUBITEM_STATUSES).map(([k,v])=>`<button type="button" class="r135-status-${k}" data-r135-status="${k}" aria-label="${v||'Clear status'}">${esc(v)}</button>`).join(''),'status','Choose '+column.name);p?.node.addEventListener('click',e=>{const k=e.target.closest('[data-r135-status]')?.dataset.r135Status;if(k){closePopup();void update(row.id,subitemPatch(column,k==='none'?null:k));}});};
 const pickPerson=(anchor,row,column)=>{const people=same().people,value=subitemValue(row,column),assigned=people.find(p=>p.id===value);const p=show(anchor,`<div class="r135-owner-search">${assigned?'<span class="r135-owner-chip">'+esc(assigned.name)+button('clear',icon('x',13),'Remove '+assigned.name)+'</span>':''}<input type="search" placeholder="Search names" aria-label="Search board members"></div><p>Board members</p><div class="r135-owner-list">${people.filter(x=>x.id!==value).map(x=>`<button type="button" data-r135-owner="${esc(x.id)}" data-r135-search="${esc((x.name+' '+x.role).toLowerCase())}"><span class="r135-avatar">${avatar(x)}</span>${esc(x.name)}</button>`).join('')||'<p>No one else is on this board.</p>'}</div>`,'owner','Choose '+column.name);if(!p)return;const search=p.node.querySelector('input');search.addEventListener('input',()=>{for(const b of p.node.querySelectorAll('[data-r135-owner]'))b.hidden=!b.dataset.r135Search.includes(search.value.toLowerCase().trim());});p.node.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const id=b.dataset.r135Action==='clear'?null:b.dataset.r135Owner;if(id===undefined)return;closePopup();void update(row.id,subitemPatch(column,id));});mountAvatars?.(p.node);search.focus();};
 const pickDate=(anchor,row,column)=>{const value=subitemValue(row,column);let [year,month]=(value||today()).split('-').map(Number);month--;const p=show(anchor,'','date','Choose '+column.name);if(!p)return;const now=today();
  const draw=()=>{p.node.innerHTML=`<div class="r135-date-top">${button('today','Today','Today')}${value?button('clear','Clear','Clear date'):''}</div><div class="r135-date-input"><input type="date" aria-label="Date" value="${esc(value||'')}"></div><div class="r135-calendar-nav">${button('prev',icon('chevron-left',16),'Previous month')}<strong>${new Date(year,month,1).toLocaleDateString('en-US',{month:'long',year:'numeric'})}</strong>${button('next',icon('chevron-right',16),'Next month')}</div><div class="r135-calendar">${['Mo','Tu','We','Th','Fr','Sa','Su'].map(x=>`<span>${x}</span>`).join('')}${monthDays(year,month).map(d=>`<button type="button" data-r135-day="${d.date}" class="${d.current?'':'outside'} ${d.date===now?'today':''} ${d.date===value?'selected':''}" aria-label="${d.date}">${d.day}</button>`).join('')}</div>`;p.place();};draw();
  const choose=next=>{closePopup();if(next!==value)void update(row.id,subitemPatch(column,next));};
  p.node.addEventListener('change',e=>{if(e.target.type==='date'&&isDate(e.target.value))choose(e.target.value);});
  p.node.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.r135Action;if(b.dataset.r135Day)choose(b.dataset.r135Day);else if(a==='today')choose(today());else if(a==='clear')choose(null);else if(a==='prev'||a==='next'){const d=new Date(year,month+(a==='next'?1:-1),1);year=d.getFullYear();month=d.getMonth();draw();}});};
 const renameColumn=key=>{const column=model.columns.find(c=>c.key===key),title=panel.querySelector(`[data-r135-head="${CSS.escape(key)}"] .r135-head-title`);if(column&&title)edit(title,{value:column.name,label:'Column name',maxLength:80,save:name=>{if(name)void columns('rename',key,{name},'The column was not renamed.');}});};
 const columnMenu=(anchor,key)=>{const column=model.columns.find(c=>c.key===key);if(!column)return;show(anchor,menuRow('rename','Rename','pencil')+menuRow('delete','Delete','trash-2'),'menu','Options for '+column.name)?.node.addEventListener('click',async e=>{const a=e.target.closest('button')?.dataset.r135Action;if(!a)return;closePopup();if(a==='rename')renameColumn(key);if(a==='delete'&&await columns('delete',key,{},'The column was not deleted.'))onUndo('Column '+column.name+' deleted',()=>columns('restore',key,{},'The column was not restored.'));});};
 const addColumn=anchor=>show(anchor,SUBITEM_COLUMN_TYPES.map(([k,l,i])=>menuRow(k,l,i)).join(''),'menu','Add a subitem column')?.node.addEventListener('click',async e=>{const a=e.target.closest('button')?.dataset.r135Action,type=SUBITEM_COLUMN_TYPES.find(([k])=>k===a);if(!type)return;closePopup();if(await columns('add',null,{name:type[1],data_type:a},'The column was not added.')&&addedColumn)renameColumn(addedColumn);});
 const open=row=>{closePopup();openDrawer({row,parentTitle:scope.title,active,editable:allowed(),boardId,parentId,api,people:same().people,rename:title=>update(row.id,{title}),getRow:()=>rowOf(row.id),onCount:n=>{const item=model.items.find(r=>r.id===row.id);if(item&&item.update_count!==n){item.update_count=n;paint();}}});};
 const submit=input=>{const title=input.value.trim();if(!title)return;input.value='';void create(title);};
 panel.addEventListener('submit',e=>{if(!e.target.matches('[data-r135-add]'))return;e.preventDefault();e.stopPropagation();submit(e.target.elements.title);});
 panel.addEventListener('focusout',e=>{const input=e.target;if(!input.matches('[data-r135-add] input'))return;
  // Leaving the box adds what was typed. A redraw also blurs it, and can replace it before this
  // runs, so look at the box that is there now: if it has the focus, the person never left.
  win.setTimeout(()=>{const now=panel.querySelector('[data-r135-add] input');if(now&&doc.activeElement!==now)submit(now);},0);});
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'&&e.target.matches('[data-r135-add] input')){e.preventDefault();e.stopPropagation();e.target.value='';e.target.blur();}});
 panel.addEventListener('change',e=>{if(e.target.matches('[data-r135-all]')){for(const r of rows())if(!r.pending)e.target.checked?selected.add(r.id):selected.delete(r.id);paint();}
  if(e.target.matches('[data-r135-check]')){const id=e.target.closest('[data-r135-id]').dataset.r135Id;e.target.checked?selected.add(id):selected.delete(id);paint();}e.stopPropagation();});
 panel.addEventListener('dblclick',e=>{const head=e.target.closest('[data-r135-head]');if(head&&manage()&&extended&&!e.target.closest('button'))renameColumn(head.dataset.r135Head);});
 panel.addEventListener('click',e=>{const b=e.target.closest('[data-r135-action]');if(!b||b.disabled||!active())return;e.stopPropagation();const action=b.dataset.r135Action;
  if(action==='reload'){panel.innerHTML='<p role="status">Loading subitems…</p>';void load();return;}
  if(action==='column-add'){addColumn(b);return;}if(action==='column-menu'){columnMenu(b,b.dataset.r135Column);return;}
  if(action==='selected-clear'){selected.clear();paint();return;}if(action==='selected-delete'){const ids=[...selected];selected.clear();void remove(ids);return;}if(action==='selected-duplicate'){const ids=[...selected];selected.clear();ids.forEach(duplicate);return;}
  const row=rowOf(b.closest('[data-r135-id]')?.dataset.r135Id),column=model.columns.find(c=>c.key===b.dataset.r135Column);if(!row)return;
  if(action==='open'){open(row);return;}
  if(action==='menu'){show(b,subitemMenuMarkup({editable:allowed(),remove:canRemove(row),extended}),'menu','Options for '+row.title)?.node.addEventListener('click',ev=>{const c=ev.target.closest('button');if(!c||c.disabled)return;const a=c.dataset.r135Action;closePopup();if(a==='open')open(row);if(a==='title')editTitle(panel.querySelector(`[data-r135-id="${CSS.escape(row.id)}"] .r135-name`),row);if(a==='duplicate')void duplicate(row.id);if(a==='delete')void remove([row.id]);});return;}
  if(!allowed())return;
  if(action==='title')editTitle(b,row);else if(column&&action==='status')pickStatus(b,row,column);else if(column&&action==='people')pickPerson(b,row,column);else if(column&&action==='date')pickDate(b,row,column);else if(column&&action==='text')editText(b,row,column);else if(column&&action==='checkbox')void update(row.id,subitemPatch(column,subitemValue(row,column)===true?null:true));});
 attach();void load();
 return {close,attach,active,
  /** Called right before a full redraw, which drops the focused field with the old table. attach() gives it back. */
  hold:()=>{held=panel.contains(doc.activeElement)&&doc.activeElement.matches('input:not([type=checkbox])')?doc.activeElement:null;},parentId,refresh:()=>{if(active()&&!operations.length&&!editor)void load();},focusAdd:()=>panel.querySelector('[data-r135-add] input')?.focus(),
  editing:()=>active()&&(!!popup||!!editor||operations.length>0||panel.contains(doc.activeElement)&&doc.activeElement.matches('input:not([type=checkbox])'))};
}

const when=value=>new Date(value).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function updateMarkup(u,editing){return `<li class="r135-update" data-r135-update="${esc(u.id)}"><header><span class="r135-avatar">${avatarImageMarkup(initials(u.author_name||'?'),{path:u.author_avatar||null,userId:u.author_avatar?u.author_id:null})}</span><strong>${esc(u.author_name||'Former member')}</strong><time datetime="${esc(u.created_at)}">${esc(when(u.created_at))}${u.edited_at?' · edited':''}</time>${u.can_edit?button('update-edit',icon('pencil',15),'Edit update'):''}${u.can_delete?button('update-delete',icon('trash-2',15),'Delete update'):''}</header>${editing?`<form data-r135-update-edit><textarea name="body" maxlength="5000" aria-label="Edit update" required>${esc(u.body)}</textarea><div>${button('update-cancel','Cancel','Cancel')}<button type="submit" class="primary">Save</button></div></form>`:`<p>${esc(u.body)}</p>`}</li>`;}
/** A subitem's own page: its name and its updates. */
export function mountSubitemDrawer(host,{row,parentTitle,active,editable,boardId,parentId,api,rename,getRow,onCount,mountAvatars,close,board}){
 host.innerHTML=`<aside class="board-item-drawer mb129-drawer r135-drawer" data-aps-dark-skip data-aps-input-native data-aps-search-native role="dialog" aria-modal="true" aria-label="Subitem ${esc(row.title)}"><header class="mb129-header">${button('close',icon('x',20),'Close','','data-mb129-close')}<div class="r135-drawer-title"><small>${esc(parentTitle)}</small><input type="text" data-mb129-title aria-label="Subitem name" maxlength="240" value="${esc(row.title)}" ${editable?'':'readonly'}></div></header><div class="mb129-content"><section class="r135-updates-page">${editable?'<form data-r135-post><textarea name="body" maxlength="5000" placeholder="Write an update" aria-label="Write an update" required></textarea><div><button type="submit" class="primary" disabled>Update</button></div></form>':''}<p role="alert" class="r135-error" hidden></p><ul class="r135-update-list" aria-live="polite"><li class="r135-update-note" role="status">Loading updates…</li></ul></section></div></aside>`;
 const dispose=bindItemDrawerWidth(host,board),list=host.querySelector('.r135-update-list'),alert=host.querySelector('[role=alert]'),title=host.querySelector('[data-mb129-title]'),post=host.querySelector('[data-r135-post]');
 let updates=[],editing=null,busy=false;const scope={p_board_id:boardId,p_parent_id:parentId,p_subitem_id:row.id};
 const draw=()=>{list.innerHTML=updates.length?updates.map(u=>updateMarkup(u,editing===u.id)).join(''):'<li class="r135-update-note"><strong>No updates yet</strong>'+(editable?'<span>Share progress with everyone on this board.</span>':'')+'</li>';mountAvatars?.(list);};
 const accept=value=>{if(value?.subitem_id!==row.id||!Array.isArray(value.updates))throw Error('Updates could not be verified.');updates=value.updates;onCount(updates.length);draw();};
 const run=async work=>{if(busy||!active())return false;busy=true;alert.hidden=true;try{const value=await work();if(host.isConnected)accept(value);return true;}catch(e){if(host.isConnected){alert.textContent=e?.message||'The update was not saved.';alert.hidden=false;if(!updates.length)draw();}return false;}finally{busy=false;}};
 const mutate=(action,id,body)=>run(()=>api.rpc('wm_board_subitem_update_mutate_v1',{...scope,p_action:action,p_update_id:id,p_body:body},{retryUnauthorized:false}));
 void run(()=>api.rpc('wm_board_subitem_updates_read_v1',scope));
 title.addEventListener('blur',()=>{const next=title.value.trim(),now=getRow()?.title||row.title;if(!next||next===now||!editable){title.value=now;return;}void rename(next).then(ok=>{if(!ok&&host.isConnected)title.value=getRow()?.title||now;});});
 title.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();title.blur();}if(e.key==='Escape'){e.stopPropagation();title.value=getRow()?.title||row.title;title.blur();}});
 post?.addEventListener('input',()=>{post.querySelector('[type=submit]').disabled=!post.elements.body.value.trim();});
 host.addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();const form=e.target,body=form.elements.body.value.trim();if(!body)return;const submit=form.querySelector('[type=submit]');submit.disabled=true;
  if(form===post){if(await mutate('post',null,body)){form.reset();}else submit.disabled=false;}else{const id=editing;editing=null;if(!await mutate('edit',id,body)){editing=id;draw();const field=list.querySelector('textarea');if(field)field.value=body;}}});
 host.addEventListener('click',e=>{const b=e.target.closest('button');if(e.target===host||b?.hasAttribute('data-mb129-close')){close();return;}const id=b?.closest('[data-r135-update]')?.dataset.r135Update;if(!id)return;const a=b.dataset.r135Action;if(a==='update-edit'){editing=id;draw();list.querySelector('textarea')?.focus();}if(a==='update-cancel'){editing=null;draw();}if(a==='update-delete'&&host.ownerDocument.defaultView.confirm('Delete this update?'))void mutate('delete',id,null);});
 host.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();if(editing){editing=null;draw();}else close();}if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&e.target.matches('textarea')){e.preventDefault();e.target.form.requestSubmit();}
  if(e.key==='Tab'){const a=[...host.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea')];if(e.shiftKey&&e.target===a[0]){e.preventDefault();a.at(-1)?.focus();}else if(!e.shiftKey&&e.target===a.at(-1)){e.preventDefault();a[0]?.focus();}}});
 (post?.elements.body||host.querySelector('[data-mb129-close]')).focus();return dispose;
}
