/** APSYNTRA CRM — progressive search-bar and authorized suggestion experience.
 * Existing inputs and delegated input handlers remain the source of truth.
 * No remote search, telemetry, persisted history, raw GPS, or permissions changes.
 * CSP-safe: Floating UI results only toggle predefined CSS classes.
 */
import {createLucideActionIcon} from './action-menu-experience.js?v=cp-crm-dropdown-02a2-20261205-r143e10';
import {loadPinnedFloatingUI} from './select-experience.js?v=cp-crm-dropdown-02a2-20261205';
import {showForegroundPopover,supportsForegroundPopover} from './foreground-overlay.js?v=cp-crm-dropdown-02a2-20261205';
import {registerDropdownTrigger,registerOpenDropdown,isDropdownInteractionTarget} from './dropdown-manager.js?v=cp-crm-dropdown-02a2-20261205';

export const SEARCH_SELECTOR='input[type="search"],input.search-input:not([type]),input.search-input[type="text"]';
export const MAX_SEARCH_SUGGESTIONS=6;
export const MAX_SEARCH_CANDIDATES=200;
export const LOCAL_SEARCH_SOURCES=Object.freeze({
 'board-search':'.board-card[data-searchable]',
 'search-issues':'.issue-row[data-searchable]',
 'search-board-items':'[data-searchable]',
 'search-system-roles':'tr[data-searchable]',
 'search-workspace-members':'tr[data-searchable]',
 'filter-role-permission-modules':'tr[data-searchable]',
 'search-role-proposals':'tr[data-searchable]'
});
let serial=0;
export function isSearchField(input){
 return input?.tagName==='INPUT'&&
  (input.type==='search'||input.classList?.contains?.('search-input')&&
    (input.type==='text'||!input.hasAttribute?.('type')))&&
  !input.disabled&&!input.readOnly&&!input.closest?.('[data-aps-search-native]');
}
export function normalizeSearchQuery(value){
 return String(value||'').trim().toLocaleLowerCase().slice(0,160);
}
export function localSearchOptions(nodes,query,{limit=MAX_SEARCH_SUGGESTIONS}={}){
 const q=normalizeSearchQuery(query);
 if(!q||!nodes?.length)return [];
 const out=[],seen=new Set();
 const count=Math.min(MAX_SEARCH_CANDIDATES,nodes.length);
 for(let i=0;i<count;i++){
  const node=nodes[i];
  if(!node||node.hidden||node.closest?.('[hidden],[aria-hidden="true"]'))continue;
  const haystack=String(node.getAttribute?.('data-searchable')||'').toLocaleLowerCase();
  if(!haystack.includes(q))continue;
  const visible=node.querySelector?.('h3,strong,.board-item-open,.board-heading-label');
  const label=String(visible?.textContent||'').replace(/\s+/g,' ').trim().slice(0,100);
  const key=label.toLocaleLowerCase();
  if(!key.includes(q)||seen.has(key))continue;
  seen.add(key);
  out.push(Object.freeze({label}));
  if(out.length>=Math.max(1,Math.min(MAX_SEARCH_SUGGESTIONS,limit)))break;
 }
 return out;
}
export function nextSearchOption(options,current,direction=1){
 if(!options.length)return -1;
 if(current<0&&direction<0)return options.length-1;
 return ((current+direction)%options.length+options.length)%options.length;
}
function accessibleName(input){
 const named=input.getAttribute('aria-label');
 if(named?.trim())return named.trim();
 const label=input.labels?.[0]?.textContent?.replace(/\s+/g,' ').trim();
 return String(label||input.getAttribute('placeholder')||'Search').slice(0,180);
}
function enterAnimation(node,win){
 if(typeof node.animate!=='function'||win?.matchMedia?.(
  '(prefers-reduced-motion: reduce)')?.matches)return;
 node.animate([{opacity:.96},{opacity:1}],{duration:90,easing:'ease-out'});
}
function positionSuggestions(input,menu,stillOpen){
 let disposed=false,stop=null;
 void loadPinnedFloatingUI().then(lib=>{
  if(disposed||!stillOpen()||!lib?.computePosition||!lib?.autoUpdate)return;
  const position=()=>lib.computePosition(input,menu,{
   placement:'bottom-start',strategy:'absolute',
   middleware:[lib.offset(8),lib.flip({padding:9}),lib.shift({padding:9}),
    lib.size({padding:9,apply({availableHeight}){
     menu.classList.toggle('aps-search-compact',availableHeight<170);
     menu.classList.toggle('aps-search-medium',availableHeight>=170&&availableHeight<260);
    }})]
  }).then(({placement,middlewareData})=>{
   if(disposed||!stillOpen())return;
   menu.classList.toggle('aps-search-above',placement.startsWith('top'));
   menu.classList.toggle('aps-search-align-end',
    placement.endsWith('end')||Number(middlewareData?.shift?.x||0)<-6);
  }).catch(()=>{});
  stop=lib.autoUpdate(input,menu,position,{
   ancestorScroll:true,ancestorResize:true,elementResize:true,layoutShift:true
  });
 }).catch(()=>{});
 return ()=>{disposed=true;stop?.();stop=null;};
}
/** Enhances present and future search inputs, including authorization-gated routes. */
export function startSearchExperience(root=globalThis.document?.body){
 const doc=root?.ownerDocument||globalThis.document;
 if(!root?.querySelectorAll||!doc||typeof MutationObserver!=='function')return ()=>{};
 const win=doc.defaultView||globalThis.window;
 let running=true;
 const controls=new Map();
 function attach(input){
  if(!running||!input?.isConnected||controls.has(input)||!isSearchField(input))return;
  // In older engines without top-layer anchors keep the existing search filter,
  // but never show an autocomplete popup that may be clipped.
  const source=win?.CSS?.supports&&!supportsForegroundPopover(doc)?
   null:LOCAL_SEARCH_SOURCES[input.id]||null;
  const id='aps-search-'+(++serial);
  const abort=new AbortController();
  const releaseTrigger=registerDropdownTrigger(input);
  const shell=doc.createElement('span');
  shell.className='aps-search-field';
  const icon=doc.createElement('span');
  icon.className='aps-search-mark';
  icon.setAttribute('aria-hidden','true');
  const glyph=createLucideActionIcon('search',doc);
  if(glyph)icon.append(glyph);
  const clear=doc.createElement('button');
  clear.className='aps-search-clear';
  clear.type='button';
  clear.setAttribute('aria-label','Clear '+accessibleName(input));
  clear.setAttribute('title','Clear search');
  const cross=createLucideActionIcon('x',doc);
  if(cross)clear.append(cross);
  const menu=doc.createElement('span');
  menu.id=id+'-listbox';
  menu.className='aps-search-suggestions';
  menu.setAttribute('role','listbox');
  menu.setAttribute('aria-label',accessibleName(input)+' suggestions');
  menu.hidden=true;
  const status=doc.createElement('span');
  status.className='aps-search-status';
  status.id=id+'-status';
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  const beforeLabel=input.getAttribute('aria-label');
  const beforeRole=input.getAttribute('role');
  const beforeAutocomplete=input.getAttribute('aria-autocomplete');
  const beforeHasPopup=input.getAttribute('aria-haspopup');
  const beforeExpanded=input.getAttribute('aria-expanded');
  const beforeControls=input.getAttribute('aria-controls');
  const beforeActivedescendant=input.getAttribute('aria-activedescendant');
  const beforeDescribedby=input.getAttribute('aria-describedby');
  const initialFocus=doc.activeElement===input;
  // Use a local wrapper so search input's original form, ID, name, and events survive.
  input.insertAdjacentElement('beforebegin',shell);
  shell.append(icon,input,clear,menu,status);
  input.classList.add('aps-search-source');
  if(!beforeLabel&&!input.labels?.length)
   input.setAttribute('aria-label',accessibleName(input));
  if(source){
   input.setAttribute('role','combobox');
   input.setAttribute('aria-autocomplete','list');
   input.setAttribute('aria-haspopup','listbox');
   input.setAttribute('aria-expanded','false');
  }else if(!beforeRole){
   input.setAttribute('role','searchbox');
  }
  // Native search, keyboard, and browser autofill continue to use the original input.
  let suggestions=[],optionNodes=[],cursor=-1,stopPosition=null,
   stopForeground=null,stopManager=null,disposed=false;
  function restore(name,original){
   if(original===null)input.removeAttribute(name);
   else input.setAttribute(name,original);
  }
  function close(){
   if(menu.hidden)return;
   stopPosition?.();stopPosition=null;
   stopForeground?.();stopForeground=null;
   stopManager?.();stopManager=null;
   menu.hidden=true;menu.replaceChildren();
   menu.classList.remove('aps-search-above','aps-search-align-end',
    'aps-search-compact','aps-search-medium');
   if(source)input.setAttribute('aria-expanded','false');
   restore('aria-controls',beforeControls);
   restore('aria-activedescendant',beforeActivedescendant);
   suggestions=[];optionNodes=[];cursor=-1;
  }
  function destroy(){
   if(disposed)return;
   close();disposed=true;abort.abort();releaseTrigger();
   input.classList.remove('aps-search-source');
   restore('role',beforeRole);restore('aria-autocomplete',beforeAutocomplete);
   restore('aria-haspopup',beforeHasPopup);restore('aria-expanded',beforeExpanded);
   restore('aria-controls',beforeControls);
   restore('aria-activedescendant',beforeActivedescendant);
   restore('aria-describedby',beforeDescribedby);
   restore('aria-label',beforeLabel);
   if(input.isConnected&&shell.isConnected)shell.insertAdjacentElement('beforebegin',input);
   shell.remove();controls.delete(input);
  }
  function syncClear(){
   const hidden=!input.value||input.disabled||input.readOnly;
   if(clear.hidden!==hidden)clear.hidden=hidden;
  }
  function activate(index){
   if(index<0||index>=suggestions.length||index===cursor)return;
   if(cursor>=0){
    optionNodes[cursor].classList.remove('is-active');
    optionNodes[cursor].setAttribute('aria-selected','false');
   }
   cursor=index;
   optionNodes[index].classList.add('is-active');
   optionNodes[index].setAttribute('aria-selected','true');
   input.setAttribute('aria-activedescendant',optionNodes[index].id);
   optionNodes[index].scrollIntoView?.({block:'nearest'});
  }
  let accepting=false;
  function accept(index){
   if(!suggestions[index])return;
   const choice=suggestions[index].label;
   close();
   // Preserve the application's input event without reopening on our own selection.
   accepting=true;
   try{
    const changed=input.value!==choice;
    input.value=choice;
    input.focus();
    if(changed)input.dispatchEvent(new Event('input',{bubbles:true}));
   }finally{accepting=false;syncClear();}
  }
  function update(){
   if(disposed||!input.isConnected)return;
   syncClear();
   if(!source||doc.activeElement!==input||!normalizeSearchQuery(input.value)){
    close();return;
   }
   const context=input.closest('.main-content')||root;
   const matches=context.querySelectorAll(source);
   const found=localSearchOptions(matches,input.value);
   if(!found.length){status.textContent='No local suggestions';close();return;}
   const same=suggestions.length===found.length&&found.every((o,i)=>o.label===suggestions[i]?.label);
   if(same&&!menu.hidden)return;
   // Keep the same top-layer surface and positioning observers as the query changes.
   const opening=menu.hidden;
   if(cursor>=0)restore('aria-activedescendant',beforeActivedescendant);
   cursor=-1;
   suggestions=found;
   optionNodes=[];
   for(let i=0;i<found.length;i++){
    const node=doc.createElement('span');
    node.id=id+'-option-'+i;
    node.className='aps-search-option';
    node.setAttribute('role','option');
    node.setAttribute('aria-selected','false');
    node.setAttribute('data-suggestion-index',String(i));
    node.textContent=found[i].label;
    optionNodes.push(node);
   }
   menu.replaceChildren(...optionNodes);
   menu.scrollTop=0;
   const message=String(found.length)+' local suggestion'+(found.length===1?'':'s');
   if(status.textContent!==message)status.textContent=message;
   if(!opening)return;
   menu.hidden=false;
   stopForeground=showForegroundPopover(menu,input,{
    kind:'search',maxHeight:315,onDismiss:()=>close(),onPlacementFailure:close
   });
   if(!stopForeground){
    stopManager=registerOpenDropdown(input,menu,()=>close());
    if(!stopManager){close();return;}
   }
   input.setAttribute('aria-expanded','true');
   input.setAttribute('aria-controls',menu.id);
   if(!stopForeground)
    stopPosition=positionSuggestions(input,menu,()=>!menu.hidden&&input.isConnected);
   enterAnimation(menu,win);
  }
  let queued=false;
  function queueUpdate(event){
   // Update after the application's existing synchronous input/filter handling.
   if(queued||accepting||event?.isComposing)return;
   queued=true;
   queueMicrotask(()=>{queued=false;if(!disposed)update();});
  }
  function onKey(event){
   if(event.isComposing)return;
   if(event.key==='Escape'){
    if(!menu.hidden){event.preventDefault();event.stopPropagation();close();}
    return;
   }
   if(event.key==='Tab'){close();return;}
   if(!source)return;
   if(!['ArrowDown','ArrowUp','Home','End','Enter'].includes(event.key))return;
   if(menu.hidden){
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
     update();
     if(menu.hidden)return;
    }else return;
   }
   event.preventDefault();event.stopPropagation();
   if(event.key==='ArrowDown')activate(nextSearchOption(suggestions,cursor,1));
   else if(event.key==='ArrowUp')activate(nextSearchOption(suggestions,cursor,-1));
   else if(event.key==='Home')activate(0);
   else if(event.key==='End')activate(suggestions.length-1);
   else if(event.key==='Enter'&&cursor>=0)accept(cursor);
  }
  const controller={input,close,destroy,update};
  input.addEventListener('input',queueUpdate,{signal:abort.signal});
  input.addEventListener('compositionend',queueUpdate,{signal:abort.signal});
  input.addEventListener('focus',queueUpdate,{signal:abort.signal});
  input.addEventListener('keydown',onKey,{signal:abort.signal});
  input.addEventListener('blur',()=>queueMicrotask(()=>{
   const target=doc.activeElement;
   if(target!==doc.body&&target!==doc.documentElement&&
      !shell.contains(target)&&!isDropdownInteractionTarget(doc,target))close();
  }),{signal:abort.signal});
  menu.addEventListener('pointerdown',event=>event.preventDefault(),
   {signal:abort.signal});
  menu.addEventListener('click',event=>{
   const node=event.target.closest?.('[data-suggestion-index]');
   if(node)accept(Number(node.getAttribute('data-suggestion-index')));
  },{signal:abort.signal});
  clear.addEventListener('click',()=>{
   if(!input.value)return;
   close();
   input.value='';input.focus();syncClear();
   input.dispatchEvent(new Event('input',{bubbles:true}));
  },{signal:abort.signal});
  controls.set(input,controller);
  syncClear();
  if(initialFocus)input.focus();
 }
 function scan(node){
  if(node?.nodeType!==1)return;
  if(node.matches?.(SEARCH_SELECTOR))attach(node);
  node.querySelectorAll?.(SEARCH_SELECTOR).forEach(attach);
 }
 const observer=new MutationObserver(records=>{
  if(!running)return;
  for(const record of records)
   if(record.type==='childList')record.addedNodes.forEach(scan);
  for(const control of controls.values())
   if(!control.input.isConnected)control.destroy();
 });
 observer.observe(root,{childList:true,subtree:true});
 scan(root);
 return ()=>{
  if(!running)return;
  running=false;observer.disconnect();
  for(const control of controls.values())control.destroy();
  controls.clear();
 };
}
