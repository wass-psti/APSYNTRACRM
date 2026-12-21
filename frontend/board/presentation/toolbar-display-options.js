/** Temporary ordinary-board display settings; never sent to write APIs. */
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const HEIGHTS=[1,2,3];
const SWATCHES=['#85bfa9','#80e4bb','#d0ec95','#e6dba1','#fce47d','#ffd7a1','#ffd6d4','#ffbdbd','#f3a4af','#fd8bc1','#ffade3','#d0afef','#bca6e9','#bfa0c4','#9f8cc7','#acacf3','#94a7ca','#aecffd','#80c4e2','#a8e6e3','#b3e6ff','#b2d0dc','#cfd6df','#e1e1e1','#c0c0c0','#999999','#beaba4','#eebbda','#d5caba','#dec3b5','#96bdf4','#8caeb2','#e0d5fe','#d8dff8','#d0cedf','#aca1a0'];
export const PALETTE=['#f9c9f3',...SWATCHES,'#cce5ff','#d4f4dd','#ffe1a8','#ffd6e4','#e6d8fa','#ffcccc'];
export const CONDITIONS=[['eq','is'],['neq','is not'],['contains','contains'],['notcontains',"doesn't contain"],['starts','starts with'],['empty','is empty'],['notempty','is not empty']];
export const defaultRule=()=>({scope:'cell',key:'',condition:'',value:'',color:PALETTE[0]});
export const defaultDisplay=()=>({header:1,item:1,rules:[defaultRule()]});
const chevron='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="m7 10 5 5 5-5"/></svg>';
const grip='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M6 3v18m-3-15 3-3 3 3m-6 12 3 3 3-3M12 6h8M12 12h8M12 18h8"/></svg>';
export function heightMenu(kind,current){return `<div class="mb82-height-menu" data-mb82-height-menu="${kind}" hidden>${HEIGHTS.map((n,i)=>`<button type="button" data-mb82-height="${n}" data-mb82-kind="${kind}" aria-pressed="${current===n}">${grip}<span>${['Single','Double','Triple'][i]}</span></button>`).join('')}</div>`;}
const dots='<svg width="12" height="20" viewBox="0 0 12 20" fill="currentColor">'+[4,8,12,16].map(y=>`<circle cx="3" cy="${y}" r="1.3"/><circle cx="8" cy="${y}" r="1.3"/>`).join('')+'</svg>';
const cross='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>';
const drop='<svg width="14" height="16" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 2C6 5 4 8 4 11a4 4 0 0 0 8 0c0-3-2-6-4-9Z"/></svg>';
const info='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6.15"/><path d="M8 7.2v3.25"/><circle cx="8" cy="4.85" r="0.7" fill="currentColor" stroke="none"/></svg>';
function glyph(c){if(!c)return '';const type=c.type;const [color,mark]=['time','date','timeline'].includes(type)?['#9954d1','◷']:type==='formula'?['#50b8b6','ƒₓ']:type==='number'?['#50b8b6','#']:type==='status'?['#00c875','≡']:type==='people'?['#579bfc','♙']:['#ad9be9','Tᴛ'];return `<span class="mb83-glyph" data-mb84-glyph="${color}" aria-hidden="true">${mark}</span>`;}
function dropdown(field,options,value,placeholder,index,{prompt='',columns=[]}={}){
 const selected=options.find(o=>o[0]===value),searchable=field!=='scope',label=selected?.[1]??(field==='value'&&value?value:placeholder),chosen=field==='key'&&columns.find(c=>c.key===value);
 return `<div class="mb82-select mb83-${field}${chosen?' mb83-chosen':''}" data-mb83-field="${field}"><button type="button" class="mb82-trigger" data-mb82-trigger aria-expanded="false" aria-haspopup="listbox" aria-label="${esc(field)}: ${esc(label)}">${glyph(chosen)}<span class="mb83-label">${esc(label)}</span><i>${chevron}</i></button>${chosen?`<button type="button" class="mb83-clear" data-mb82-index="${index}" data-mb82-field="key" data-mb82-value="" aria-label="Clear column">${cross}</button>`:''}${searchable?`<input class="mb83-query" data-aps-search-native data-aps-input-native autocomplete="off" aria-label="Search ${field} options" placeholder="${esc(label)}" hidden>`:''}<div class="mb82-options" role="listbox" hidden>${field==='key'?'<div class="mb83-heading">Item columns</div>':''}${options.map(([v,l])=>`<button type="button" role="option" aria-selected="${v===value}" data-mb82-field="${field}" data-mb82-index="${index}" data-mb82-value="${esc(v)}" ${field==='value'?`data-aps-board-tip="${esc(l)}"`:''}>${field==='key'?glyph(columns.find(c=>c.key===v)):''}<span>${esc(l)}</span></button>`).join('')}${field==='key'?'<div class="mb83-heading">Subitem columns</div><div class="mb83-unavailable">Not available</div>':''}<div class="mb82-empty" ${options.length?'hidden':''}>${esc(prompt||'No options')}</div></div></div>`;
}
export function hasConditionalColorChanges(rules=[]){
 if(!Array.isArray(rules)||!rules.length)return false;
 if(rules.length>1)return true;
 const [rule]=rules,[defaults]=[defaultRule()];
 return ['scope','key','condition','value','color'].some(field=>(rule?.[field]??'')!==(defaults?.[field]??''));
}
export function renderColorPanel(columns,index,rules){
 const dirty=hasConditionalColorChanges(rules);
 return `<section class="mb82-color-panel" hidden aria-label="Conditional coloring"><header><span>Conditional coloring</span><button type="button" class="mb82-help" aria-label="About conditional coloring" data-aps-board-tip="Cells and rows are colored according to the last rule they match.">${info}</button><span class="mb83-spacer"></span>${dirty?'<button type="button" class="mb83-save" title="Saved views are not supported yet">Save to this view</button>':'<span class="mb87-save-disabled" tabindex="0" aria-label="Save to this view — No changes were made" data-aps-board-tip="No changes were made"><button type="button" class="mb87-save-view" disabled>Save to this view</button></span>'}</header><div class="mb82-rules">${rules.map((r,i)=>{const values=[...new Set([...index.values()].map(row=>row.get(r.key)?.display||'').filter(Boolean))].slice(0,200);const valueDisabled=!r.key||!r.condition||['empty','notempty'].includes(r.condition);return `<div class="mb87-color-row-wrap" data-mb83-rule="${i}"><div class="mb82-rule"><button type="button" class="mb83-grip" data-mb83-grip aria-label="Reorder condition (use Alt + Up or Down)"${rules.length>1?'':' disabled'}>${dots}</button><div class="mb83-color"><button type="button" class="mb83-color-trigger" data-mb83-palette aria-expanded="false" aria-label="Choose rule color" data-mb84-color="${PALETTE.includes(r.color)?r.color:PALETTE[0]}">${drop}</button><div class="mb82-palette" hidden aria-label="Rule color">${SWATCHES.map((c,j)=>`<button type="button" class="mb82-swatch" data-mb84-color="${c}" aria-label="Color ${j+1}" aria-pressed="${r.color===c}" data-mb82-index="${i}" data-mb82-field="color" data-mb82-value="${c}"></button>`).join('')}</div></div>${dropdown('scope',[['cell','Cell'],['row','Row']],r.scope,'Cell',i)}<span class="mb83-when">When</span>${dropdown('key',columns.map(c=>[c.key,c.title]),r.key,'Column',i,{columns})}${dropdown('condition',r.key?CONDITIONS:[],r.condition,'Condition',i,{prompt:r.key?'No options':'Choose a column'})}${dropdown('value',valueDisabled?[]:values.map(v=>[v,v]),r.value,r.key?'':'Value',i,{prompt:!r.key?'Choose a column':!r.condition?'Choose a condition':['empty','notempty'].includes(r.condition)?'No value required':'No options'})}${rules.length>1?`<button type="button" class="mb82-remove" data-mb82-remove="${i}" aria-label="Remove condition">${cross}</button>`:'<span></span>'}</div></div>`;}).join('')}</div><button type="button" class="mb82-new" data-mb82-new ${rules.length>=20?'disabled':''}>+ New condition</button></section>`;
}
export function updateDisplay(config,action,columns){const next={...config,rules:config.rules.map(r=>({...r}))};if(action.kind==='height'&&['header','item'].includes(action.field)&&HEIGHTS.includes(action.value))next[action.field]=action.value;else if(action.kind==='new'&&next.rules.length<20)next.rules.push(defaultRule());else if(action.kind==='remove'&&Number.isInteger(action.index)){next.rules.splice(action.index,1);if(!next.rules.length)next.rules.push(defaultRule());}else if(action.kind==='reorder'&&Number.isInteger(action.index)&&Number.isInteger(action.to)&&action.index>=0&&action.index<next.rules.length&&action.to>=0&&action.to<next.rules.length){const [rule]=next.rules.splice(action.index,1);next.rules.splice(action.to,0,rule);}else if(action.kind==='field'){const r=next.rules[action.index];if(!r)return next;const {field,value}=action;if(field==='scope'&&['cell','row'].includes(value))r.scope=value;else if(field==='key'&&(value===''||columns.some(c=>c.key===value))){r.key=value;r.condition=value?'eq':'';r.value='';}else if(field==='condition'&&CONDITIONS.some(c=>c[0]===value)){r.condition=value;r.value='';}else if(field==='value')r.value=String(value);else if(field==='color'&&PALETTE.includes(value))r.color=value;}return next;}
export function ruleMatches(r,row){if(!r.key||!r.condition||!row?.has(r.key))return false;const v=String(row.get(r.key)?.display??'').trim().toLocaleLowerCase(),target=String(r.value??'').trim().toLocaleLowerCase();if(r.condition==='empty')return !v;if(r.condition==='notempty')return !!v;if(!target)return false;return r.condition==='eq'?v===target:r.condition==='neq'?v!==target:r.condition==='contains'?v.includes(target):r.condition==='notcontains'?!v.includes(target):r.condition==='starts'?v.startsWith(target):false;}
export function cellColor(rules,row,key){let color='';for(const r of rules)if(PALETTE.includes(r.color)&&(r.scope==='row'||r.key===key)&&ruleMatches(r,row))color=r.color;return color;}
export function showDisplayPanel(menu,mode,position){const panel=menu?.querySelector('.mb81-panel');if(!panel)return;panel.querySelector('.mb81-menu').hidden=mode==='color';panel.querySelector('.mb81-pin').hidden=true;panel.classList.toggle('mb82-wide',mode==='color');const color=panel.querySelector('.mb82-color-panel');if(color)color.hidden=mode!=='color';for(const sub of panel.querySelectorAll('.mb82-height-menu'))sub.hidden=sub.dataset.mb82HeightMenu!==mode;for(const b of panel.querySelectorAll('[data-mb82-open]'))b.setAttribute('aria-expanded',String(b.dataset.mb82Open===mode));position?.(menu);const sub=panel.querySelector('.mb82-height-menu:not([hidden])');if(sub){const button=panel.querySelector(`[data-mb82-open="${mode}"]`);sub.style.top=button.offsetTop+'px';sub.classList.toggle('mb82-right',panel.getBoundingClientRect().left<240);sub.classList.toggle('mb82-inline',panel.getBoundingClientRect().left<240&&window.innerWidth-panel.getBoundingClientRect().right<240);}}
export function installDisplayMenu(root,onChange,position){
 const closeLists=except=>{root.querySelectorAll('.mb82-select').forEach(d=>{if(d!==except){d.querySelector('.mb82-options').hidden=true;d.querySelector('.mb82-trigger').setAttribute('aria-expanded','false');const q=d.querySelector('.mb83-query');if(q){q.hidden=true;q.value='';}}});root.querySelectorAll('.mb83-color').forEach(d=>{if(d!==except){d.querySelector('.mb82-palette').hidden=true;d.querySelector('[data-mb83-palette]').setAttribute('aria-expanded','false');}});};
 const filter=(d,q='')=>{const list=d.querySelector('.mb82-options'),opts=[...list.querySelectorAll('[role=option]')];let n=0;for(const o of opts){o.hidden=!o.textContent.toLocaleLowerCase().includes(q.toLocaleLowerCase());if(!o.hidden)n++;}for(const h of list.querySelectorAll('.mb83-heading,.mb83-unavailable'))h.hidden=!!q;const empty=list.querySelector('.mb82-empty');empty.hidden=n>0;};
 const openList=(d,b)=>{const list=d.querySelector('.mb82-options'),open=list.hidden;closeLists();if(!open)return;list.hidden=false;b.setAttribute('aria-expanded','true');filter(d);const q=d.querySelector('.mb83-query');if(q){q.hidden=false;q.focus({preventScroll:true});}};
 root.addEventListener('click',e=>{const b=e.target.closest?.('button');const menu=b?.closest('.mb81-overflow');if(!menu||b.disabled)return;if(b.dataset.mb82Open){showDisplayPanel(menu,b.dataset.mb82Open,position);return;}if(b.hasAttribute('data-mb82-trigger')){openList(b.closest('.mb82-select'),b);return;}if(b.hasAttribute('data-mb83-palette')){const d=b.closest('.mb83-color'),list=d.querySelector('.mb82-palette'),open=list.hidden;closeLists();list.hidden=!open;b.setAttribute('aria-expanded',String(open));return;}let action;if(b.hasAttribute('data-mb82-height'))action={kind:'height',field:b.dataset.mb82Kind,value:Number(b.dataset.mb82Height)};else if(b.hasAttribute('data-mb82-new'))action={kind:'new'};else if(b.hasAttribute('data-mb82-remove'))action={kind:'remove',index:Number(b.dataset.mb82Remove)};else if(b.dataset.mb82Field)action={kind:'field',field:b.dataset.mb82Field,index:Number(b.dataset.mb82Index),value:b.dataset.mb82Value};if(action){closeLists();onChange(action,action.kind==='height'?action.field:'color');}});
 root.addEventListener('input',e=>{if(e.target.matches?.('.mb83-query'))filter(e.target.closest('.mb82-select'),e.target.value);});
 root.addEventListener('toggle',e=>{if(e.target.matches?.('.mb81-overflow')&&!e.target.open){closeLists();showDisplayPanel(e.target,'',position);}},true);
 root.ownerDocument.addEventListener('pointerdown',e=>{if(!e.target.closest?.('.mb82-select,.mb83-color'))closeLists();},true);
 root.addEventListener('keydown',e=>{const d=e.target.closest?.('.mb82-select,.mb83-color');if(d&&e.key==='Escape'&&d.querySelector('[aria-expanded="true"]')){e.preventDefault();e.stopPropagation();closeLists();d.querySelector('button').focus();return;}if(d&&e.target.matches('.mb83-query')&&['ArrowDown','Enter'].includes(e.key)){const o=d.querySelector('[role=option]:not([hidden])');if(o){e.preventDefault();if(e.key==='Enter')o.click();else o.focus();}}if(e.target.closest?.('[data-mb83-grip]')&&e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const row=e.target.closest('.mb87-color-row-wrap'),i=Number(row.dataset.mb83Rule),to=i+(e.key==='ArrowUp'?-1:1);if(to>=0&&to<row.parentElement.children.length)onChange({kind:'reorder',index:i,to},'color');}});
 const doc=root.ownerDocument,win=doc.defaultView;
 let drag=null;
 const rows=host=>Array.from(host.children).filter(el=>el.matches('.mb87-color-row-wrap'));
 const inside=(r,x,y)=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
 function finish(commit=false){
  const d=drag;if(!d)return;drag=null;
  d.row.classList.remove('mb87-color-dragging');d.host.classList.remove('mb87-color-reordering');
  if(root.hasPointerCapture?.(d.pointerId))root.releasePointerCapture(d.pointerId);
  if(!d.host.isConnected)return;
  if(!commit||d.original.length<2){if(d.started)for(const row of d.original)d.host.append(row);return;}
  const reordered=rows(d.host);
  if(d.started&&reordered.some((row,i)=>row!==d.original[i])){
   const ordered=reordered.map(row=>Number(row.dataset.mb83Rule));
   const from=d.original.findIndex(row=>row===d.row),to=ordered.indexOf(Number(d.row.dataset.mb83Rule));
   if(from!==to&&to>=0)onChange({kind:'reorder',index:from,to},'color');
  }
 }
 root.addEventListener('pointerdown',event=>{
  const grip=event.target.closest?.('[data-mb83-grip]');
  if(!grip||grip.disabled||event.button!==0||event.isPrimary===false||drag)return;
  const row=grip.closest('.mb87-color-row-wrap'),host=row?.parentElement;
  if(!host?.matches('.mb82-rules'))return;
  const original=rows(host);if(original.length<2)return;
  event.preventDefault();grip.focus({preventScroll:true});closeLists();
  drag={row,host,original,pointerId:event.pointerId,x:event.clientX,y:event.clientY,started:false};
  try{root.setPointerCapture?.(event.pointerId);}catch{drag=null;}
 });
 root.addEventListener('pointermove',event=>{
  const d=drag;if(!d||event.pointerId!==d.pointerId)return;
  if(!d.host.isConnected){finish();return;}
  if(!d.started){if(Math.hypot(event.clientX-d.x,event.clientY-d.y)<4)return;d.started=true;d.row.classList.add('mb87-color-dragging');d.host.classList.add('mb87-color-reordering');}
  event.preventDefault();
  const target=rows(d.host).find(row=>inside(row.getBoundingClientRect(),event.clientX,event.clientY));
  if(!target||target===d.row)return;
  const order=rows(d.host),from=order.indexOf(d.row),to=order.indexOf(target);
  if(to<from)target.before(d.row);else target.after(d.row);
 });
 root.addEventListener('pointerup',event=>{const d=drag;if(!d||event.pointerId!==d.pointerId)return;const commit=d.started&&d.host.isConnected&&inside(d.host.getBoundingClientRect(),event.clientX,event.clientY);finish(commit);});
 root.addEventListener('pointercancel',event=>{if(drag?.pointerId===event.pointerId)finish();});
 root.addEventListener('lostpointercapture',event=>{if(drag?.pointerId===event.pointerId)finish();});
 doc.addEventListener('keydown',event=>{if(drag&&event.key==='Escape'){event.preventDefault();finish();}},true);
 win?.addEventListener('blur',()=>finish());
 root.addEventListener('toggle',event=>{if(drag&&event.target.matches?.('details')&&!event.target.open&&event.target.contains(drag.host))finish();},true);
}
