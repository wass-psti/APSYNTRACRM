/** Personal, temporary pinning for ordinary board item tables. No record writes. */
import {heightMenu,renderColorPanel,defaultDisplay} from './toolbar-display-options.js';
import {normalizeLayout} from './presentation.js';
import {scheduleBoardGeometry} from './layout-frame.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=k=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${({pin:'<path d="m15 3 6 6-4 2-3 6-3-3-6 6-1-1 6-6-3-3 6-3z"/>',header:'<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>',item:'<path d="M6 3v18M3 6l3-3 3 3M3 18l3 3 3-3M13 5h8M13 12h8M13 19h8"/>',color:'<path d="m3 13 9-9 9 9-8 8H9zM8 8l9 9M21 16c0 0-3 3-3 4a3 3 0 0 0 6 0c0-1-3-4-3-4"/>',edit:'<path d="m14 5 5 5M5 19l1-5L17 3l4 4-11 11zM3 21h18"/>'})[k]}</svg>`;
export function pinChoices(columns,layout){const p=normalizeLayout(layout||{},[],columns.map(c=>c.key));const by=new Map(columns.map(c=>[c.key,c]));const visible=p.columns.filter(k=>!p.hidden.includes(k));const stop=visible.indexOf('actions');return (stop<0?visible:visible.slice(0,stop)).map(k=>by.get(k));}
export function pinnedKeys(keys,through){const end=keys.indexOf(through);return keys.slice(0,Math.max(1,end+1));}
export function nextPinThrough(keys,through,key,checked){const i=keys.indexOf(key);if(i<1)return through||'';return checked?key:i>1?keys[i-1]:'';}
const glyph=c=>{const t=c.type||'text',clock=['time','date','timeline'].includes(t);const kind=clock?'clock':['formula','number','percentage'].includes(t)?'formula':t==='status'?'status':t==='people'?'people':'text';return `<span class="mb81-glyph mb81-${kind}" aria-hidden="true">${clock?'<svg width="14" height="14" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.6" fill="white"/><path d="M8 4.6V8l2.5 1.5" stroke="#9958d2" fill="none" stroke-linecap="round"/></svg>':({formula:'ƒₓ',status:'≡',people:'♙',text:'Tᴛ'})[kind]}</span>`;};
export function renderPinMenu(columns,layout,through,{available=true,display=defaultDisplay(),colorColumns=[],index=new Map()}={}){
 const choices=pinChoices(columns,layout),keys=choices.map(c=>c.key),pinned=pinnedKeys(keys,through),count=Math.max(0,pinned.length-1);
 const action=(name,k,enabled=false)=>`<button type="button" ${enabled?'data-mb81-open-pin':'disabled title="Not implemented yet"'}>${icon(k)}<span>${name}</span></button>`;
 return `<div class="board-tool-menu-panel mb81-panel"><div class="mb81-menu">${action('Pin columns'+(count?' / '+count:''),'pin',available)}${['header','item','color'].map((k,i)=>`<button type="button" data-mb82-open="${k}" aria-expanded="false" ${available?'':'disabled'}>${icon(k)}<span>${['Header height','Item height','Conditional coloring'][i]}</span></button>`).join('')}${action('Default item values','edit')}</div><section class="mb81-pin" hidden aria-label="Choose columns to pin"><header tabindex="-1">Choose columns to pin</header><div class="mb81-list"><div class="mb81-heading">Item columns</div>${choices.map((c,i)=>`<label class="mb81-choice${pinned.includes(c.key)?' is-pinned':''}" data-mb81-index="${i}">${glyph(c)}<span>${esc(c.title)}</span><input type="checkbox" data-mb81-key="${esc(c.key)}" aria-label="Pin ${esc(c.title)}" ${pinned.includes(c.key)?'checked ':''}${i===0?'disabled ':''} ${i>0?'data-aps-board-tip="Selecting an item also includes all above"':''}></label>`).join('')}<div class="mb81-heading">Subitem columns</div><div class="mb81-unavailable">Not available</div></div><footer><button type="button" disabled title="Saving a new shared view is not supported">Save as new view</button></footer></section>${heightMenu('header',display.header)}${heightMenu('item',display.item)}${renderColorPanel(colorColumns,index,display.rules.length?display.rules:[{scope:'cell',key:'',condition:'',value:'',color:'#cce5ff'}])}</div>`;
}
export function showPinPanel(menu,show=true){const panel=menu?.querySelector('.mb81-panel');if(!panel)return;panel.querySelector('.mb81-menu').hidden=show;panel.querySelector('.mb81-pin').hidden=!show;for(const sub of panel.querySelectorAll('.mb82-height-menu,.mb82-color-panel'))sub.hidden=true;panel.classList.remove('mb82-wide');for(const b of panel.querySelectorAll('[data-mb82-open]'))b.setAttribute('aria-expanded','false');}
export function installPinMenu(root,onChange,position){
 root.addEventListener('click',e=>{const b=e.target.closest?.('[data-mb81-open-pin]');if(!b)return;const d=b.closest('details');showPinPanel(d);position?.(d);d.querySelector('.mb81-pin header')?.focus({preventScroll:true});});
 root.addEventListener('change',e=>{const b=e.target.closest?.('input[data-mb81-key]');if(!b||b.disabled)return;onChange(b.dataset.mb81Key,b.checked);});
 root.addEventListener('toggle',e=>{const d=e.target;if(!d.matches?.('.mb81-overflow'))return;if(!d.open)showPinPanel(d,false);else position?.(d);},true);
 const highlight=target=>{const row=target.closest?.('.mb81-choice');const list=row?.closest('.mb81-list');if(!list)return;const index=Number(row.dataset.mb81Index);for(const r of list.querySelectorAll('.mb81-choice'))r.classList.toggle('is-range-hover',Number(r.dataset.mb81Index)<=index&&!r.classList.contains('is-pinned'));};
 root.addEventListener('pointerover',e=>highlight(e.target));
 root.addEventListener('pointerout',e=>{const list=e.target.closest?.('.mb81-list');if(list&&!e.relatedTarget?.closest?.('.mb81-choice'))for(const r of list.querySelectorAll('.is-range-hover'))r.classList.remove('is-range-hover');});
}
/** Actual header widths, not nominal colgroup widths, account for table fill and resizing.
 * Reserve a usable horizontal lane for other cells. On a narrow scroller the
 * frozen Item may cover all of that lane; temporarily scroll it with the row.
 * Do not mutate the saved pin-through setting or column widths. */
export function pinFit(widths,viewport){
 const limit=Number.isFinite(viewport)&&viewport>0?viewport:Infinity;
 const free=120;
 const scrollAll=(widths[0]||0)>limit-free;
 let left=0;
 const offsets=widths.map(width=>{
  const fits=!scrollAll&&left+width<=limit-free;
  const offset=fits?left:null;
  left+=width;
  return offset;
 });
 return {scrollAll,offsets};
}
export function observePinOffsets(root){
 const tables=[...root.querySelectorAll('table[data-mb81-pin-count],table[data-mb-selection="true"]')];
 const R=root.ownerDocument.defaultView.ResizeObserver;
 const observers=[],pending=new Map(),win=root.ownerDocument.defaultView;
 for(const table of tables){
  const headers=[...table.querySelectorAll('thead tr:first-child > th')];
  const n=Math.max(1,Number(table.dataset.mb81PinCount)||0);
  const scroll=table.closest('.board-group-scroll');
  const measure=()=>{
   if(!table.isConnected)return;
   const widths=Array.from({length:n},(_,i)=>headers[i]?.getBoundingClientRect().width||0);
   const {scrollAll,offsets}=pinFit(widths,scroll?.clientWidth||Infinity);
   return ()=>{
    if(!table.isConnected)return;
    table.toggleAttribute('data-mb-narrow-scroll',scrollAll);
    // The add row's box spans the board name column (CP-BOARD-POLISH-03).
    if(widths[0]>0&&table.style.getPropertyValue('--mb-name-width')!==Math.round(widths[0])+'px')table.style.setProperty('--mb-name-width',Math.round(widths[0])+'px');
    const set=(key,value)=>{if(table.style.getPropertyValue(key)!==value)table.style.setProperty(key,value);};
    offsets.forEach((left,i)=>{
     const fits=left!==null;
     set('--mb81-offset-'+i,fits?left+'px':'auto');
     set('--mb81-layer-'+i,fits?'3':'1');
     set('--mb81-head-layer-'+i,fits?'6':'2');
    });
   };
  };
  const sync=()=>pending.set(table,scheduleBoardGeometry(win,table,measure));
  sync();
  if(R){
   const obs=new R(sync);
   headers.slice(0,n).forEach(header=>obs.observe(header));
   if(scroll)obs.observe(scroll);
   observers.push(obs);
  }
 }
 return ()=>{observers.forEach(obs=>obs.disconnect());for(const cancel of pending.values())cancel();pending.clear();};
}
