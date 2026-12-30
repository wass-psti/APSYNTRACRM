/** CP-BOARD-ROWS-01: Monday's bar for selected rows, and the small dialogs it opens.
 * Presentation only. The host passes callbacks that run the signed actions.
 * Markup uses classes only (the CSP forbids inline styles); styles live in
 * essential-monday.css. */
import {lucideMarkup} from '../../lucide-icons.js?v=cp-crm-icon-01d-20261204';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const icon=(name,size=20)=>'<svg class="lucide lucide-'+name+'" viewBox="0 0 24 24" width="'+size+'" height="'+size+
 '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';

export const ROWS_BAR_ACTIONS=Object.freeze([
 ['duplicate','Duplicate','copy'],['export','Export','upload'],['archive','Archive','archive'],
 ['delete','Delete','trash-2'],['move','Move to','arrow-right']
]);

/** The bar's markup. `term` is the plural or singular item word ("Items", "Board name"). */
export function renderRowsBar({count=0,term='Items',canEdit=false,busy=false}={}){
 const allowed=action=>action==='export'||canEdit;
 return '<div class="mb-rows-bar" role="region" aria-label="Selected items" data-rows-bar>'+
  '<div class="mb-rows-bar-count"><span class="mb-rows-bar-number" data-rows-count>'+esc(count)+'</span>'+
  '<span class="mb-rows-bar-label" data-rows-label>'+esc(term)+' selected</span></div>'+
  '<div class="mb-rows-bar-actions">'+ROWS_BAR_ACTIONS.map(([action,label,glyph])=>
   '<button type="button" class="mb-rows-bar-action" data-rows-action="'+action+'"'+
   (action==='move'?' aria-haspopup="menu" aria-expanded="false"':'')+
   (busy||!allowed(action)?' disabled':'')+(allowed(action)?'':' title="You need edit access to change these items"')+'>'+
   icon(glyph)+'<span>'+label+'</span></button>').join('')+'</div>'+
  '<span class="mb-rows-bar-divider" aria-hidden="true"></span>'+
  '<button type="button" class="mb-rows-bar-close" data-rows-action="clear" aria-label="Clear selection">'+icon('x',18)+'</button></div>';
}

/** Keeps one bar in the page. Returns the element, or null when it is hidden. */
export function syncRowsBar(doc,{visible=false,count=0,term='Items',canEdit=false,busy=false,onAction}={}){
 let host=doc.querySelector('[data-rows-bar-host]');
 if(!visible||count<1){
  closeRowsMenu(doc);
  host?.remove();
  return null;
 }
 const key=JSON.stringify([count,term,canEdit,busy]);
 if(!host){
  host=doc.createElement('div');host.className='mb-rows-bar-host';host.setAttribute('data-rows-bar-host','');
  host.addEventListener('click',event=>{
   const button=event.target.closest('[data-rows-action]');
   if(!button||button.disabled)return;
   host.rowsAction?.(button.dataset.rowsAction,button);
  });
  doc.body.append(host);
 }
 host.rowsAction=onAction;
 if(host.dataset.rowsKey!==key){
  const focused=doc.activeElement?.closest?.('[data-rows-action]')?.dataset.rowsAction;
  host.innerHTML=renderRowsBar({count,term,canEdit,busy});host.dataset.rowsKey=key;
  if(focused)host.querySelector('[data-rows-action="'+focused+'"]')?.focus({preventScroll:true});
 }
 return host;
}

// ---------------------------------------------------------------------------
// Menus (Move to, groups, boards)
// ---------------------------------------------------------------------------
export function closeRowsMenu(doc){
 const menu=doc.querySelector('[data-rows-menu]');
 if(!menu)return;
 menu.rowsCleanup?.();menu.remove();
 doc.querySelector('[data-rows-action="move"]')?.setAttribute('aria-expanded','false');
}
function placeMenu(doc,menu,anchor){
 const w=doc.defaultView,r=anchor.getBoundingClientRect(),m=menu.getBoundingClientRect();
 const left=Math.max(8,Math.min(r.left+r.width/2-m.width/2,w.innerWidth-m.width-8));
 // Above the bar, or below an anchor near the top of the window.
 const above=r.top-m.height-10;
 const top=above>=8?above:Math.max(8,Math.min(r.bottom+6,w.innerHeight-m.height-8));
 menu.style.left=left+'px';menu.style.top=top+'px';
}
function openMenu(doc,anchor,markup,{label,onClick,onInput}={}){
 closeRowsMenu(doc);
 const menu=doc.createElement('div');
 menu.className='mb-rows-menu';menu.setAttribute('data-rows-menu','');menu.setAttribute('role','menu');
 if(label)menu.setAttribute('aria-label',label);
 menu.innerHTML=markup;doc.body.append(menu);placeMenu(doc,menu,anchor);
 anchor.setAttribute('aria-expanded','true');
 const outside=event=>{if(!menu.contains(event.target)&&!anchor.contains(event.target))closeRowsMenu(doc);};
 const keys=event=>{
  if(event.key==='Escape'){event.preventDefault();closeRowsMenu(doc);anchor.focus({preventScroll:true});return;}
  if(!['ArrowDown','ArrowUp'].includes(event.key)||!menu.contains(doc.activeElement))return;
  const items=[...menu.querySelectorAll('button:not([hidden]):not(:disabled)')].filter(b=>!b.closest('[hidden]'));
  const i=items.indexOf(doc.activeElement);event.preventDefault();
  items[(i+(event.key==='ArrowDown'?1:items.length-1))%items.length]?.focus();
 };
 doc.addEventListener('pointerdown',outside,true);doc.addEventListener('keydown',keys,true);
 menu.rowsCleanup=()=>{doc.removeEventListener('pointerdown',outside,true);doc.removeEventListener('keydown',keys,true);};
 menu.addEventListener('click',event=>{const b=event.target.closest('button[data-rows-choice]');if(b&&!b.disabled)onClick?.(b.dataset.rowsChoice,b);});
 if(onInput)menu.addEventListener('input',event=>onInput(event.target.value,menu));
 (menu.querySelector('input')||menu.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});
 return menu;
}

/** "Move to" opens "Move to group" and "Move to board". */
export function openRowsMoveMenu(doc,anchor,{onGroup,onBoard,canMoveBoard=true}={}){
 return openMenu(doc,anchor,
  '<button type="button" role="menuitem" data-rows-choice="group">Move to group</button>'+
  '<button type="button" role="menuitem" data-rows-choice="board"'+(canMoveBoard?'':' disabled')+'>Move to board</button>',
  {label:'Move to',onClick:choice=>choice==='group'?onGroup?.():onBoard?.()});
}

/** A searchable list ("Choose group", "Choose board"). Entries: {id,label,color?,detail?}. */
export function openRowsPicker(doc,anchor,{title,placeholder='Search',entries=[],empty='Nothing to choose',onChoose}={}){
 const list=entries.map(entry=>'<button type="button" role="menuitem" class="mb-rows-picker-option" data-rows-choice="'+esc(entry.id)+'" data-rows-search="'+esc(String(entry.label||'').toLowerCase())+'">'+
  (entry.color?'<span class="mb-rows-picker-dot" data-rows-color="'+esc(entry.color)+'" aria-hidden="true"></span>':'')+
  '<span class="mb-rows-picker-text">'+esc(entry.label)+'</span>'+(entry.detail?'<small>'+esc(entry.detail)+'</small>':'')+'</button>').join('');
 const menu=openMenu(doc,anchor,
  '<div class="mb-rows-picker-head">'+esc(title)+'</div>'+
  '<label class="mb-rows-picker-search">'+icon('search',15)+'<input type="search" placeholder="'+esc(placeholder)+'" aria-label="'+esc(placeholder)+'" autocomplete="off"></label>'+
  '<div class="mb-rows-picker-list">'+(list||'')+'</div><p class="mb-rows-picker-empty"'+(entries.length?' hidden':'')+'>'+esc(empty)+'</p>',
  {label:title,onClick:id=>onChoose?.(id),onInput:(value,el)=>{
   const q=value.trim().toLowerCase();let shown=0;
   for(const b of el.querySelectorAll('[data-rows-search]')){b.hidden=!!q&&!b.dataset.rowsSearch.includes(q);if(!b.hidden)shown++;}
   el.querySelector('.mb-rows-picker-empty').hidden=shown>0;
  }});
 // Group colours come from a closed palette, set as a CSS custom property (no inline style attribute in markup).
 for(const dot of menu.querySelectorAll('[data-rows-color]')){
  const color=dot.dataset.rowsColor;
  if(/^#[0-9a-f]{3,8}$/i.test(color))dot.style.setProperty('--mb-rows-dot',color);
 }
 placeMenu(doc,menu,anchor);
 return menu;
}

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------
/** Monday's plain confirmation: title, one line, Cancel and a blue action. Resolves true or false. */
export function confirmRowsDialog(doc,{title,message='',confirmLabel='Delete',details=[]}={}){
 return new Promise(resolve=>{
  const opener=doc.activeElement;
  const dialog=doc.createElement('dialog');
  dialog.className='mb-rows-dialog';dialog.setAttribute('aria-labelledby','mb-rows-dialog-title');
  dialog.innerHTML='<h2 id="mb-rows-dialog-title">'+esc(title)+'</h2>'+(message?'<p>'+esc(message)+'</p>':'')+
   (details.length?'<ul class="mb-rows-dialog-list">'+details.map(d=>'<li>'+esc(d)+'</li>').join('')+'</ul>':'')+
   '<div class="mb-rows-dialog-actions"><button type="button" class="mb-rows-dialog-cancel" data-rows-dialog="cancel">Cancel</button>'+
   '<button type="button" class="mb-rows-dialog-confirm" data-rows-dialog="confirm">'+esc(confirmLabel)+'</button></div>';
  let result=false;
  dialog.addEventListener('click',event=>{
   const action=event.target.closest('[data-rows-dialog]')?.dataset.rowsDialog;
   if(action){result=action==='confirm';dialog.close();}
   else if(event.target===dialog)dialog.close();
  });
  dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus?.({preventScroll:true});resolve(result);},{once:true});
  doc.body.append(dialog);dialog.showModal();
  dialog.querySelector('[data-rows-dialog="confirm"]').focus();
 });
}

/** Read-only view of a trashed or archived item: group, then each column and its value. */
export function showRowsItemView(doc,{title,boardName='',groupTitle='',groupColor='',cells=[]}={}){
 const dialog=doc.createElement('dialog');
 dialog.className='mb-rows-dialog mb-rows-item-view';dialog.setAttribute('aria-labelledby','mb-rows-view-title');
 dialog.innerHTML='<button type="button" class="mb-rows-view-close" data-rows-dialog="close" aria-label="Close">'+icon('x',18)+'</button>'+
  '<h2 id="mb-rows-view-title">'+esc(title)+'</h2>'+(boardName?'<p class="mb-rows-view-path">'+icon('chevron-right',12)+esc(boardName)+'</p>':'')+
  '<dl class="mb-rows-view-cells"><div><dt>'+icon('layers',15)+'Group</dt><dd><span class="mb-rows-view-group"><span class="mb-rows-picker-dot" data-rows-color="'+esc(groupColor)+'" aria-hidden="true"></span>'+esc(groupTitle)+'</span></dd></div>'+
  cells.map(c=>'<div><dt>'+icon('columns-3',15)+esc(c.name)+'</dt><dd>'+(c.value?esc(c.value):'<span class="mb-rows-view-empty" aria-label="Empty"></span>')+'</dd></div>').join('')+'</dl>';
 dialog.addEventListener('click',event=>{if(event.target.closest('[data-rows-dialog="close"]')||event.target===dialog)dialog.close();});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 doc.body.append(dialog);
 const dot=dialog.querySelector('[data-rows-color]');
 if(dot&&/^#[0-9a-f]{3,8}$/i.test(groupColor))dot.style.setProperty('--mb-rows-dot',groupColor);
 dialog.showModal();dialog.querySelector('[data-rows-dialog="close"]').focus();
 return dialog;
}
