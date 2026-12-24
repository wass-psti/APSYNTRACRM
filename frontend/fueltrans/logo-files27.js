// CP-FT-UI-27: Logo Files gallery (reference: the Monday.com FuelTrans app).
// Brand colours live in ui27.css ([data-logo-id]) because the CSP forbids style attributes.
// Every logo is served from this repository. The page's Content Security Policy
// only allows same-origin images, so the old Monday.com CDN links could never
// render as previews. Hover a card for "Preview"; click it for the detail dialog.

import {lucideMarkup} from '../lucide-icons.js?v=cp-ft-shell-46-20261217';

const asset=path=>new URL(`./assets/${path}`,import.meta.url).href;

export const LOGO_FILES27=Object.freeze([
 {id:'unioil',name:'UNIOIL',category:'Client',file:'unioil.png',path:'clients/unioil.png',format:'PNG',bytes:172275,color:'#F26522',
  description:'UNIOIL client wordmark — white lettering on the brand orange field.'},
 {id:'aramco',name:'ARAMCO',category:'Client',file:'aramco.png',path:'clients/aramco.png',format:'PNG',bytes:81354,color:'#00A651',
  description:'ARAMCO client wordmark — white lowercase lettering on the brand green field.'},
 {id:'petron',name:'PETRON',category:'Client',file:'petron.png',path:'clients/petron.png',format:'PNG',bytes:79738,color:'#E31B23',
  description:'PETRON client wordmark — navy lettering with the red and blue chevron mark.'},
 {id:'rephil',name:'REPHIL',category:'Client',file:'rephil.png',path:'clients/rephil.png',format:'PNG',bytes:316924,color:'#1D4ED8',
  description:'REPHIL client mark — white lettering on the red oval with the sun emblem.'},
 {id:'fueltrans',name:'Fueltrans',category:'Internal',file:'fueltrans-logo.webp',path:'brand/fueltrans-logo.webp',format:'WEBP',bytes:5544,color:'#0B3D91',
  description:'Fueltrans Support portal mark — blue swoosh roundel used in the sidebar.'},
 {id:'watchdog',name:'Watchdog Automation',category:'Internal',file:'watchdog-automation-logo.webp',path:'brand/watchdog-automation-logo.webp',format:'WEBP',bytes:7624,color:'#DC2626',
  description:'Watchdog Automation icon — red and teal fan with the pointing-hand cursor.'},
 {id:'wass',name:'WASS',category:'Internal',file:'wass-logo.png',path:'brand/wass-logo.png',format:'PNG',bytes:31753,color:'#0D9488',
  description:'WASS abbreviated logo — red and teal gradient split with WA·SS lettering and watchdog cursor icon.'},
 {id:'watchdog-2',name:'Watchdog Automation 2',category:'Internal',file:'watchdog-automation-2-logo.png',path:'brand/watchdog-automation-2-logo.png',format:'PNG',bytes:4149,color:'#DC2626',
  description:'Watchdog Automation horizontal lockup — icon with the Watchdog Automation wordmark.'}
].map(logo=>Object.freeze({...logo,src:asset(logo.path)})));

export const LOGO_FILTERS27=Object.freeze(['all','client','internal']);

export function formatBytes27(bytes){
 const n=Number(bytes);
 if(!Number.isFinite(n)||n<0)return '—';
 if(n<1024)return `${n} B`;
 if(n<1024*1024)return `${Math.round(n/1024)} KB`;
 return `${(n/1024/1024).toFixed(1)} MB`;
}

export function filterLogos27(logos,{filter='all',search=''}={}){
 const q=String(search||'').trim().toLowerCase();
 return logos.filter(logo=>(filter==='all'||logo.category.toLowerCase()===filter)&&
  (!q||logo.name.toLowerCase().includes(q)||logo.file.toLowerCase().includes(q)||logo.category.toLowerCase().includes(q)));
}

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
// Pinned Lucide registry (AGENTS.md: no ad hoc icon paths in legacy UI).
const ICON={search:'search',image:'image',grid:'layout-grid',list:'list',expand:'maximize-2',close:'x',external:'external-link',info:'info'};
const icon=name=>`<svg class="ft-logo27-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${lucideMarkup(ICON[name])}</svg>`;

function card(logo,view){
 const meta=`${esc(logo.format)} <span aria-hidden="true">·</span> ${esc(formatBytes27(logo.bytes))}`;
 return `<li class="ft-logo27-card ft-logo27-${view}" data-logo-id="${esc(logo.id)}">
  <button type="button" class="ft-logo27-open" data-logo-open="${esc(logo.id)}" aria-label="Preview ${esc(logo.name)} logo">
   <span class="ft-logo27-preview"><img src="${esc(logo.src)}" alt="" loading="lazy" decoding="async"><span class="ft-logo27-hover">${icon('expand')}Preview</span></span>
   <span class="ft-logo27-body"><span class="ft-logo27-title"><strong>${esc(logo.name)}</strong><span class="ft-logo27-chip is-${esc(logo.category.toLowerCase())}">${esc(logo.category)}</span></span>
    <small class="ft-logo27-meta">${meta}${view==='list'?` <span aria-hidden="true">·</span> ${esc(logo.file)}`:''}</small></span>
  </button></li>`;
}

/** Logo Files page body. `ui` holds {filter, search, view}. */
export function renderLogoFiles27(ui){
 const shown=filterLogos27(LOGO_FILES27,ui);
 const chip=(id,label)=>`<button type="button" class="ft-logo27-filter${ui.filter===id?' is-active':''}" data-logo-filter="${id}" aria-pressed="${ui.filter===id}">${label}</button>`;
 const viewButton=(id,label)=>`<button type="button" class="ft-logo27-view${ui.view===id?' is-active':''}" data-logo-view="${id}" aria-pressed="${ui.view===id}" aria-label="${label}">${icon(id)}</button>`;
 return `<section class="ft-logo27" aria-label="Logo Files">
  <header class="ft-logo27-head"><h1>Logo Files</h1><p>Brand assets for all registered client organizations and internal systems</p></header>
  <div class="ft-logo27-tools">
   <label class="ft-logo27-search">${icon('search')}<span class="ft-visually-hidden">Search logos</span><input type="search" id="ft-logo-search" placeholder="Search logos..." value="${esc(ui.search)}" autocomplete="off"></label>
   <div class="ft-logo27-filters" role="group" aria-label="Logo category">${chip('all','All')}${chip('client','Client')}${chip('internal','Internal')}</div>
   <div class="ft-logo27-views" role="group" aria-label="Layout">${viewButton('grid','Grid view')}${viewButton('list','List view')}</div>
  </div>
  <p class="ft-logo27-count">${icon('image')}<span data-logo-count>${shown.length} logo${shown.length===1?'':'s'} available</span></p>
  ${shown.length?`<ul class="ft-logo27-${ui.view==='list'?'list':'grid'}" data-logo-list>${shown.map(logo=>card(logo,ui.view==='list'?'list':'grid')).join('')}</ul>`:'<p class="ft-logo27-empty">No logos match your search.</p>'}
  <dialog class="ft-logo27-dialog" id="ft-logo-dialog" aria-labelledby="ft-logo-dialog-title"></dialog>
 </section>`;
}

export function renderLogoDialog27(logo){
 return `<div class="ft-logo27-dialog-inner" data-logo-id="${esc(logo.id)}">
  <header><span class="ft-logo27-dialog-badge">${icon('image')}</span><div><h2 id="ft-logo-dialog-title">${esc(logo.name)} Logo</h2><p>${esc(logo.file)} · ${esc(formatBytes27(logo.bytes))}</p></div>
   <button type="button" class="ft-logo27-close" data-logo-close aria-label="Close">${icon('close')}</button></header>
  <div class="ft-logo27-stage"><img src="${esc(logo.src)}" alt="${esc(logo.name)} logo"></div>
  <dl class="ft-logo27-facts">
   <div><dt>Category</dt><dd>${esc(logo.category)}</dd></div>
   <div><dt>Format</dt><dd>${esc(logo.format)}</dd></div>
   <div><dt>File Size</dt><dd>${esc(formatBytes27(logo.bytes))}</dd></div>
   <div><dt>Brand Color</dt><dd><span class="ft-logo27-swatch" aria-hidden="true"></span>${esc(logo.color)}</dd></div>
  </dl>
  <p class="ft-logo27-note">${icon('info')}${esc(logo.description)}</p>
  <a class="ft-logo27-original" href="${esc(logo.src)}" target="_blank" rel="noopener noreferrer">${icon('external')}Open Original</a>
 </div>`;
}

/** Wires search, filters, layout toggle, hover preview and the detail dialog. */
export function bindLogoFiles27(scope,ui,rerender){
 const search=scope.querySelector('#ft-logo-search');
 if(search)search.addEventListener('input',()=>{
  ui.search=search.value;
  const start=search.selectionStart;
  rerender();
  const next=scope.querySelector('#ft-logo-search');
  if(next){next.focus();try{next.setSelectionRange(start,start);}catch{/* type=search */}}
 });
 for(const b of scope.querySelectorAll('[data-logo-filter]'))b.onclick=()=>{ui.filter=b.dataset.logoFilter;rerender();};
 for(const b of scope.querySelectorAll('[data-logo-view]'))b.onclick=()=>{ui.view=b.dataset.logoView;rerender();};
 const dialog=scope.querySelector('#ft-logo-dialog');
 if(!dialog)return;
 const close=()=>{if(dialog.open)dialog.close();};
 for(const b of scope.querySelectorAll('[data-logo-open]'))b.onclick=()=>{
  const logo=LOGO_FILES27.find(item=>item.id===b.dataset.logoOpen);if(!logo)return;
  dialog.innerHTML=renderLogoDialog27(logo);
  dialog.querySelector('[data-logo-close]').onclick=close;
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
  dialog.querySelector('[data-logo-close]').focus();
  dialog.addEventListener('close',()=>b.focus({preventScroll:true}),{once:true});
 };
 // A click on the dimmed backdrop (the dialog element itself) closes it.
 dialog.addEventListener('click',event=>{if(event.target===dialog)close();});
}
