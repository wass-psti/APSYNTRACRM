/** Revision 107: ordinary-board Status choices, using stable stored IDs.
 * Revision 144: the cell picker follows monday.com's Status popover. */
import {mountPopup,closeOpenPicker,guardedSave,errorLine,icon,esc as escapeHtml,randomId,attachRowReorder} from './essential-popup.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const STATUS_PALETTE=[['#037f4c','Grass green'],['#9cd326','Bright green'],['#cab641','Saladish'],['#ffcb00','Egg yolk'],['#ff642e','Orange'],['#ffadad','Peach'],['#ff7575','Sunset'],['#bb3354','Berry'],['#e50073','Lipstick'],['#ff5ac4','Bubblegum'],['#ff99e7','Light pink'],['#a25ddc','Purple'],['#784bd1','Dark purple'],['#7e3b8a','Plum'],['#401694','Deep purple'],['#5559df','Indigo'],['#225091','Navy'],['#579bfc','Sky blue'],['#4ecdc4','Turquoise'],['#66ccff','Light blue'],['#75b7cb','Steel blue'],['#a1b1c3','Blue gray'],['#808080','Gray'],['#333333','Charcoal'],['#805344','Brown'],['#e484b7','Rose'],['#c1a88a','Tan'],['#9de1ed','Ice'],['#d49b8e','Dusty rose'],['#2166c5','Royal blue'],['#195b62','Teal'],['#bda8f5','Lavender'],['#a9bce7','Periwinkle'],['#a6a1bf','Muted purple'],['#594343','Dark brown']];
export const DEFAULT_STATUS_ID='mb107_default';
export function newStatusConfig(){return {labels:[{id:'done',name:'Done',color:'#00c875',active:true,description:''},{id:'in_progress',name:'Working on it',color:'#fdab3d',active:true,description:''},{id:'blocked',name:'Stuck',color:'#e2445c',active:true,description:''},{id:DEFAULT_STATUS_ID,name:'Default Label',color:'#c4c4c4',active:true,description:''}],default_label_id:DEFAULT_STATUS_ID};}
export const statusLabelName=l=>String(l?.name||l?.label||l?.title||l?.id||'');
export function statusPaint(color){const hex=String(color||'').toLowerCase();return STATUS_PALETTE.some(x=>x[0]===hex)||['#00c875','#fdab3d','#e2445c','#c4c4c4'].includes(hex)?hex:({'#7f8a9a':'#c4c4c4','#4f7df3':'#579bfc','#e64f70':'#ff5ac4','#22c55e':'#00c875','#23b784':'#4ecdc4','#f59e0b':'#fdab3d','#d9a227':'#fdab3d','#ef4444':'#e2445c','#8b5cf6':'#a25ddc','#6d5bd0':'#a25ddc','#2a9bb8':'#4ecdc4','#d54a9c':'#ff5ac4'})[hex]||'#c4c4c4';}
export function validateStatusDraft(labels){if(!Array.isArray(labels)||labels.length<1||labels.length>50||!labels.some(l=>l.active!==false))throw Error('Keep 1–50 labels and at least one active label.');const names=new Set(),ids=new Set();return labels.map(l=>{const name=String(l.name??l.label??l.title??'').trim(),id=String(l.id),color=String(l.color||'').toLowerCase();if(!name||name.length>80||names.has(name.toLowerCase())||ids.has(id)||!/^[A-Za-z0-9_:-]{1,96}$/.test(id)||!/^#[0-9a-f]{6}$/.test(color))throw Error('Enter unique label names (1–80 characters) and valid colors.');names.add(name.toLowerCase());ids.add(id);return {id,name,color,active:l.active!==false,description:String(l.description||'').trim().slice(0,240)};});}
export function positionColumnPopup(popup,trigger,{center=false}={}){const r=trigger.getBoundingClientRect(),p=popup.getBoundingClientRect(),win=trigger.ownerDocument.defaultView;let x=center?r.left+r.width/2-p.width/2:r.left-p.width+24; x=Math.max(8,Math.min(x,win.innerWidth-p.width-8));let y=r.bottom+6;if(y+p.height>win.innerHeight-8&&r.top-p.height-6>=8)y=r.top-p.height-6; y=Math.max(8,Math.min(y,win.innerHeight-p.height-8));popup.style.setProperty('left',x+'px');popup.style.setProperty('top',y+'px');popup.style.setProperty('right','auto');}
/** Align the column catalog beside its header trigger; leave room for the close control. */
export function positionQuickColumnPicker(popup,trigger){
 const r=trigger.getBoundingClientRect(),p=popup.getBoundingClientRect(),win=trigger.ownerDocument.defaultView;
 const gutter=8,closeRoom=28,inside=win.innerWidth-p.width<2*gutter+closeRoom;
 const rightRoom=inside?gutter:gutter+closeRoom;
 const x=Math.max(gutter,Math.min(r.left-p.width-4,win.innerWidth-p.width-rightRoom));
 const y=Math.max(gutter,Math.min(r.top-4,win.innerHeight-p.height-gutter));
 popup.toggleAttribute('data-mb108-close-inside',inside);
 popup.style.setProperty('left',x+'px');popup.style.setProperty('top',y+'px');popup.style.setProperty('right','auto');
 // A header plus is the close control too, unless it is covered or clipped.
 // Keep the separate close affordance for contextual-menu and narrow layouts.
 const header=trigger.matches?.('[data-action="board-add-column"]');
 const doc=trigger.ownerDocument;
 // Hide the fallback before hit testing, since it can itself cover the trigger.
 popup.toggleAttribute('data-mb111-header-close',!!header);
 const bounds=popup.getBoundingClientRect();
 const centerX=r.left+r.width/2,centerY=r.top+r.height/2;
 const outside=!(centerX>=bounds.left&&centerX<=bounds.right&&centerY>=bounds.top&&centerY<=bounds.bottom);
 const hit=header&&outside&&r.left>=0&&r.right<=win.innerWidth&&r.top>=0&&r.bottom<=win.innerHeight&&trigger.contains(doc.elementFromPoint?.(centerX,centerY));
 popup.toggleAttribute('data-mb111-header-close',!!hit);
 if(header&&!hit)popup.toggleAttribute('data-mb108-close-inside',true);
}

/** Closes whichever Essential picker is open (they share one shell). */
export function closeStatusPicker(){closeOpenPicker();}

/**
 * Status popover.
 * View: one full-width coloured button per active label, then "Edit Labels".
 * Choosing saves and closes. A cell that has a label also offers a blank choice
 * that clears it.
 * Edit: a bordered row per label (paint-bucket swatch, name, "..." menu) and
 * "+ New label". Every change saves by itself: a name when its field is left or on
 * Enter, everything else at once. "Apply" only returns to the choices.
 * The stored blank entry (DEFAULT_STATUS_ID) is kept in the column but never shown.
 */
export function openStatusPicker(trigger,{column,value,canManage=false,mountAvatars,onChoose,onApply,onError,initialEditing=false}={}){
 let extra=null;
 const shell=mountPopup(trigger,{className:'mb144-status-popup',label:'Status labels',mountAvatars,
  onEscape:()=>{if(extra){extra=null;draw();return true;}if(editing){editing=false;void commit();draw();return true;}return false;},
  onClose:()=>{if(editing)void commit();}});
 if(!shell)return;
 const clone=list=>list.map(l=>({...l}));
 const isBlank=l=>l.id===DEFAULT_STATUS_ID;
 const stored=(column?.config?.labels||[]).map(l=>({...l,name:statusLabelName(l)}));
 const blank=stored.filter(isBlank);
 let labels=stored.filter(l=>!isBlank(l));
 let saved=clone(labels);
 let editing=initialEditing&&canManage;
 const current=String(value??'');

 // One save at a time; changes made meanwhile are sent when it finishes.
 let saving=null,again=false;
 const fingerprint=list=>JSON.stringify(list.map(l=>[l.id,String(l.name||'').trim(),String(l.color||'').toLowerCase(),l.active!==false,String(l.description||'').trim()]));
 const named=()=>labels.filter(l=>String(l.name||'').trim());
 function status(text,isError=false){
  const line=shell.popup.querySelector('[data-label-status]');
  if(line){line.textContent=text;line.classList.toggle('mb144-error',isError);line.setAttribute('role',isError?'alert':'status');}
 }
 /** Saves the labels when they changed. A new label without a name waits. */
 async function commit({revert=false}={}){
  if(typeof onApply!=='function')return;
  if(saving){again=true;return saving;}
  const next=named();
  if(fingerprint(next)===fingerprint(saved)){status('');return;}
  let validated;
  // Renaming an existing label to nothing is not a deletion.
  try{
   if(labels.some(l=>!String(l.name||'').trim()&&saved.some(s=>s.id===l.id)))throw Error('Enter a label name.');
   validated=validateStatusDraft([...next,...blank]);
  }catch(error){shell.state.error=error.message;status(error.message,true);if(!shell.popup.isConnected)onError?.(error);return;}
  shell.state.error='';status('Saving…');
  saving=(async()=>{
   try{
    await onApply(validated,column?.config?.default_label_id||null);
    saved=clone(validated.filter(l=>!isBlank(l)));
    status('');
   }catch(error){
    again=false;
    if(revert){labels=clone(saved);extra=null;}
    shell.state.error=error?.message||'Unable to save. Refresh before retrying.';
    if(!shell.popup.isConnected)onError?.(error);
    else if(revert)draw();
    else status(shell.state.error,true);
   }finally{saving=null;}
  })();
  await saving;
  if(again){again=false;await commit();}
 }

 function viewMarkup(){
  const active=named().filter(l=>l.active!==false);
  const clearable=!!current&&current!==DEFAULT_STATUS_ID&&(!column?.required||blank.some(l=>l.active!==false));
  return '<div class="mb144-status-choices" role="listbox" aria-label="Status">'+
    active.map(l=>'<button type="button" role="option" class="mb144-status-choice" data-choice="'+escapeHtml(l.id)+
     '" data-mb140-paint="'+statusPaint(l.color)+'" aria-selected="'+(current===String(l.id))+'"'+
     (l.description?' title="'+escapeHtml(l.description)+'"':'')+'>'+escapeHtml(l.name)+'</button>').join('')+
    (clearable?'<button type="button" role="option" class="mb144-status-choice mb144-status-blank" data-choice="'+
     (column?.required?DEFAULT_STATUS_ID:'')+'" data-mb140-paint="#c4c4c4" aria-label="Clear status" title="Clear status" aria-selected="false"></button>':'')+
   '</div>'+
   (canManage?'<hr class="mb144-divider"><button type="button" class="mb144-text-action" data-edit>'+
     icon('pencil',15)+'<span>Edit Labels</span></button>':'')+
   errorLine(shell.state.error);
 }

 function rowExtra(l,i){
  if(extra?.i!==i)return '';
  if(extra.kind==='palette')return '<div class="mb144-palette" role="group" aria-label="Label colour">'+
   STATUS_PALETTE.map(([c,n])=>'<button type="button" data-pick-color="'+c+'" data-mb140-paint="'+c+'" '+
    'aria-label="'+escapeHtml(n)+'" title="'+escapeHtml(n)+'"'+(statusPaint(l.color)===c?' aria-pressed="true"':'')+'></button>').join('')+'</div>';
  if(extra.kind==='menu')return '<div class="mb144-row-menu" role="menu">'+
   '<button type="button" role="menuitem" data-describe="'+i+'">'+icon('align-left',15)+'<span>Add label description</span></button>'+
   '<button type="button" role="menuitem" data-activate="'+i+'" title="'+(l.active===false?'Make this label available again':
    'This label won\u2019t be available in the column label options')+'">'+icon('ban',15)+'<span>'+
    (l.active===false?'Activate label':'Deactivate label')+'</span></button>'+
   '<button type="button" role="menuitem" data-delete="'+i+'"'+
    (String(l.id)===current?' aria-disabled="true" title="You can\u2019t delete a label while in use"':'')+'>'+
    icon('trash-2',15)+'<span>Delete label</span></button></div>';
  return '<textarea class="mb144-description" data-description="'+i+'" maxlength="240" aria-label="Label description" '+
   'placeholder="Add label description">'+escapeHtml(l.description||'')+'</textarea>';
 }

 function editMarkup(){
  return '<div class="mb144-label-list">'+labels.map((l,i)=>
   '<div class="mb144-row-wrap" data-reorder="'+i+'">'+
    '<button type="button" class="mb145-grip" data-grip aria-label="Move '+escapeHtml(l.name||'label')+'. Use the arrow keys." title="Drag to reorder">'+icon('grip-vertical',14)+'</button>'+
    '<div class="mb144-label-row'+(l.active===false?' is-inactive':'')+'">'+
    '<button type="button" class="mb144-swatch" data-color="'+i+'" data-mb140-paint="'+statusPaint(l.color)+'" '+
     'aria-label="Change label colour">'+icon('paint-bucket',14)+'</button>'+
    '<input data-name="'+i+'" maxlength="80" aria-label="Label name" placeholder="Add label" value="'+escapeHtml(l.name)+'">'+
    '<button type="button" class="mb144-row-more" data-more="'+i+'" aria-label="Label options" '+
     'aria-haspopup="menu" aria-expanded="'+(extra?.kind==='menu'&&extra.i===i)+'">'+icon('ellipsis',16)+'</button>'+
   '</div>'+rowExtra(l,i)+'</div>').join('')+'</div>'+
   '<button type="button" class="mb144-new-label" data-new'+(labels.length+blank.length>=50?' disabled':'')+'>'+icon('plus',14)+'<span>New label</span></button>'+
   '<p class="mb144-label-status'+(shell.state.error?' mb144-error':'')+'" data-label-status role="'+(shell.state.error?'alert':'status')+'">'+escapeHtml(shell.state.error||(saving?'Saving…':''))+'</p>'+
   '<button type="button" class="mb144-apply" data-apply>Apply</button>';
 }

 function draw(){
  shell.popup.classList.toggle('is-editing',editing);
  shell.paint(editing?editMarkup():viewMarkup());
 }

 shell.popup.addEventListener('input',e=>{
  if(e.target.hasAttribute('data-name'))labels[Number(e.target.dataset.name)].name=e.target.value;
  if(e.target.hasAttribute('data-description'))labels[Number(e.target.dataset.description)].description=e.target.value;
 });
 shell.popup.addEventListener('focusout',e=>{
  if(editing&&shell.popup.isConnected&&e.target.matches?.('[data-name],[data-description]'))void commit();
 });
 shell.popup.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.hasAttribute('data-name')){e.preventDefault();void commit();}
 });
 shell.popup.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled||b.getAttribute('aria-disabled')==='true'||shell.state.busy)return;
  e.stopPropagation();shell.state.error='';
  const d=b.dataset;
  if('choice' in d){await guardedSave(shell,draw,()=>onChoose(d.choice||null));return;}
  if('apply' in d){
   await commit();
   if(shell.state.error||!shell.popup.isConnected)return;
   if(initialEditing){shell.close();return;}
   labels=named();editing=false;extra=null;draw();
   shell.popup.querySelector('button')?.focus({preventScroll:true});
   return;
  }
  let change=null;
  if('edit' in d){editing=true;extra=null;}
  else if('new' in d){
   labels=[...named(),{id:randomId('label_'),name:'',color:nextLabelColor(labels),active:true,description:''}];extra=null;
  }
  else if('color' in d||'more' in d){
   const kind='color' in d?'palette':'menu',i=Number(d.color??d.more);
   extra=extra?.kind===kind&&extra.i===i?null:{kind,i};
  }
  else if('pickColor' in d){labels[extra.i].color=d.pickColor;extra=null;change={};}
  else if('describe' in d){extra={kind:'description',i:Number(d.describe)};}
  else if('activate' in d){const l=labels[Number(d.activate)];l.active=l.active===false;extra=null;change={revert:true};}
  else if('delete' in d){labels.splice(Number(d.delete),1);extra=null;change={revert:true};}
  draw();
  if('new' in d)shell.popup.querySelector('[data-name="'+(labels.length-1)+'"]')?.focus();
  if('describe' in d)shell.popup.querySelector('[data-description]')?.focus();
  if('edit' in d)shell.popup.querySelector('input[data-name]')?.focus();
  if(change)await commit(change);
 });
 // Drag the grip (or use the arrow keys on it) to reorder labels.
 attachRowReorder(shell.popup,{onReorder:(order,opts={})=>{
  labels=order.map(i=>labels[i]).filter(Boolean);
  extra=null;draw();
  if(Number.isInteger(opts.focus))shell.popup.querySelectorAll('[data-reorder] [data-grip]')[order.indexOf(opts.focus)]?.focus();
  void commit();
 }});
 draw();
 (shell.popup.querySelector('[aria-selected="true"]')||shell.popup.querySelector('button:not(:disabled)'))
  ?.focus({preventScroll:true});
}
/** A new label starts with a colour the column does not use yet. */
function nextLabelColor(labels){
 const used=new Set(labels.map(l=>statusPaint(l.color)));
 return ['#2166c5','#a25ddc','#ff5ac4','#037f4c','#ff642e','#66ccff','#9cd326','#784bd1','#cab641','#bb3354']
  .find(color=>!used.has(color))||STATUS_PALETTE.find(([color])=>!used.has(color))?.[0]||'#2166c5';
}
