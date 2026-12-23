import {showForegroundPopover,supportsForegroundPopover} from './foreground-overlay.js?v=cp-crm-dropdown-02a2-20261205';
import {registerDropdownTrigger,registerOpenDropdown} from './dropdown-manager.js?v=cp-crm-dropdown-02a2-20261205';

/** Shared APSYNTRA CRM select-only combobox enhancement.
 * Native selects remain authoritative for values, validity, and form events.
 * No application data, credentials, coordinates, or telemetry enter positioning.
 * If the pinned Floating UI module cannot load, selects remain native.
 */
export const FLOATING_CORE_URL='https://unpkg.com/@floating-ui/core@1.8.0/dist/floating-ui.core.umd.min.js';
export const FLOATING_SELECT_URL='https://unpkg.com/@floating-ui/dom@1.8.0/dist/floating-ui.dom.umd.min.js';
/** Load the two official, pinned UMD artifacts from the already-approved CSP host.
 * The consuming application and all dropdown behavior remain native ES modules.
 */
let floatingPromise=null;
/** One pinned loader is shared by select dropdowns and action menus. */
export function loadPinnedFloatingUI(){
 if(globalThis.FloatingUIDOM)return Promise.resolve(globalThis.FloatingUIDOM);
 if(floatingPromise)return floatingPromise;
 floatingPromise=(async()=>{
  const doc=globalThis.document;
  if(!doc?.head)throw Error('Floating UI needs a browser document');
  const inject=src=>new Promise((resolve,reject)=>{
   const script=doc.createElement('script');
   script.src=src;script.async=true;script.referrerPolicy='no-referrer';
   script.onload=resolve;
   script.onerror=()=>reject(Error('Floating UI asset unavailable'));
   doc.head.append(script);
  });
  if(!globalThis.FloatingUICore)await inject(FLOATING_CORE_URL);
  if(!globalThis.FloatingUIDOM)await inject(FLOATING_SELECT_URL);
  return globalThis.FloatingUIDOM;
 })().catch(error=>{floatingPromise=null;throw error;});
 return floatingPromise;
}
export const MAX_FLOATING_OPTIONS=400;
const FILTER_THRESHOLD=10;
function searchKey(text){
 return text.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase();
}
let sequence=0;
export function isStandardSelect(select){
 return select?.tagName==='SELECT'&&!select.multiple&&Number(select.size||0)<=1&&
  !!select.options?.length&&select.options.length<=MAX_FLOATING_OPTIONS&&
  !select.hasAttribute?.('data-aps-select-native')&&
  !select.closest?.('[data-aps-select-native]');
}
export function readSelectOptions(select){
 return Array.from(select?.options||[],(opt,index)=>{
  const group=opt.parentElement?.tagName==='OPTGROUP'?opt.parentElement:null;
  return Object.freeze({
   index,value:String(opt.value??''),
   text:String(opt.textContent??'').trim()||String(opt.value??''),
   disabled:!!opt.disabled||!!group?.disabled,
   group:group?String(group.label||''):''
  });
 });
}
export function nextSelectableIndex(options,current,step){
 if(!options?.some(x=>!x.disabled))return -1;
 for(let n=1;n<=options.length;n++){
  const i=((current+n*step)%options.length+options.length)%options.length;
  if(!options[i].disabled)return i;
 }
 return -1;
}
export function findSelectTypeahead(options,text,after=-1){
 const q=String(text||'').trim().toLocaleLowerCase();
 if(!q||!options?.length)return -1;
 for(let n=1;n<=options.length;n++){
  const i=(after+n+options.length)%options.length;
  if(!options[i].disabled&&
     options[i].text.toLocaleLowerCase().startsWith(q))return i;
 }
 return -1;
}
function accessibleLabel(select){
 const named=select.getAttribute('aria-label');
 if(named?.trim())return named.trim();
 for(const label of Array.from(select.labels||[])){
  const parts=[];
  for(const child of Array.from(label.childNodes||[])){
   if(child===select||child.nodeType===1&&
      (child.tagName==='SELECT'||child.contains?.(select)))continue;
   parts.push(child.textContent||'');
  }
  const labelText=parts.join(' ').replace(/\s+/g,' ').trim();
  if(labelText)return labelText.slice(0,160);
 }
 return String(select.getAttribute('title')||select.name||select.id||'Choose option')
  .replace(/[_-]+/g,' ').trim().slice(0,160);
}
function animateOpen(panel,win){
 if(typeof panel.animate!=='function'||win.matchMedia?.(
  '(prefers-reduced-motion: reduce)')?.matches)return;
 // Placement reads the live bounds. Scaling here feeds smaller dimensions
 // back to ResizeObserver and makes the surface jump on its first frames.
 panel.animate([{opacity:.96},{opacity:1}],
  {duration:90,easing:'cubic-bezier(.2,.8,.2,1)'});
}
export function startSelectExperience(root=globalThis.document?.body,{
 loadFloating=loadPinnedFloatingUI
}={}){
 const doc=root?.ownerDocument||globalThis.document,win=globalThis.window;
 if(!root?.querySelectorAll||!doc||!win||typeof MutationObserver!=='function')
  return ()=>{};
 let running=true,libPromise=null;
 const controls=new Map(),pending=new WeakSet(),failed=new WeakSet();
 // CP-SHELL-04: a background re-render (window-focus refresh, polling) can replace
 // a select element while its list is open; the list then vanished on the first
 // click. Remember that, and re-open the replacement select that has the same id.
 let reopen=null;
 const REOPEN_WINDOW_MS=1500;
 function library(){
  if(!libPromise){
   libPromise=Promise.resolve().then(loadFloating).then(lib=>{
    for(const key of ['computePosition','autoUpdate','offset','flip','shift','size'])
     if(typeof lib?.[key]!=='function')throw Error('Floating UI DOM unavailable');
    return lib;
   }).catch(()=>{libPromise=null;throw Error('Floating UI load failed');});
  }
  return libPromise;
 }
 function attach(select,lib){
  if(!running||!select.isConnected||controls.has(select)||!isStandardSelect(select))
   return;
  // Unsupported engines retain the native select rather than a clipped imitation.
  if(win.CSS?.supports&&!supportsForegroundPopover(doc))return;
  const id='aps-select-'+(++sequence),abort=new AbortController();
  const anchor=doc.createElement('span');
  anchor.className='aps-select-anchor';
  const trigger=doc.createElement('div');
  const text=doc.createElement('span'),chevron=doc.createElement('span');
  trigger.className='aps-select-trigger';
  trigger.setAttribute('role','combobox');
  trigger.setAttribute('aria-haspopup','listbox');
  trigger.setAttribute('aria-expanded','false');
  const releaseTrigger=registerDropdownTrigger(trigger);
  text.className='aps-select-caption';
  chevron.className='aps-select-chevron';
  chevron.setAttribute('aria-hidden','true');
  trigger.append(text,chevron);
  const originalTab=select.getAttribute('tabindex');
  const originalHidden=select.getAttribute('aria-hidden');
  let popup=null,stopPosition=null,stopForeground=null,stopManager=null,items=[],nodes=[],cursor=-1;
  let filter=null,openEvents=null;
  let typed='',typedAt=0,disposed=false;
  function close(focus=false){
   if(!popup)return;
   stopPosition?.();stopPosition=null;
   stopForeground?.();stopForeground=null;
   stopManager?.();stopManager=null;
   openEvents?.abort();openEvents=null;filter=null;typed='';
   const old=popup;popup=null;items=[];nodes=[];cursor=-1;
   trigger.setAttribute('aria-expanded','false');
   trigger.removeAttribute('aria-controls');
   trigger.removeAttribute('aria-activedescendant');
   old.remove();
   if(focus&&trigger.isConnected)trigger.focus();
  }
  function destroy(){
   if(disposed)return;
   if(popup&&!select.isConnected&&select.id)reopen={id:select.id,at:Date.now()};
   close(false);disposed=true;abort.abort();releaseTrigger();
   trigger.remove();
   if(select.isConnected&&anchor.isConnected)anchor.insertAdjacentElement('afterend',select);
   anchor.remove();
   select.classList.remove('aps-select-source');
   if(originalTab===null)select.removeAttribute('tabindex');
   else select.setAttribute('tabindex',originalTab);
   if(originalHidden===null)select.removeAttribute('aria-hidden');
   else select.setAttribute('aria-hidden',originalHidden);
   controls.delete(select);
  }
  function unavailable(){
   return select.disabled||select.matches?.(':disabled');
  }
  function sync(){
   if(disposed)return;
   if(!isStandardSelect(select)){destroy();return;}
   const option=select.options[select.selectedIndex];
   const selected=option?.textContent?.trim()||option?.value||'Select an option';
   if(text.textContent!==selected)text.textContent=selected;
   trigger.dataset.placeholder=select.value===''?'true':'false';
   trigger.setAttribute('aria-label',accessibleLabel(select)+' — '+selected);
   trigger.setAttribute('aria-required',String(select.required));
   trigger.setAttribute('aria-disabled',String(unavailable()));
   trigger.tabIndex=unavailable()?-1:0;
   if(unavailable())close(false);
   if(select.getAttribute('aria-invalid')==='true')trigger.setAttribute('aria-invalid','true');
   else if(!select.validity?.valueMissing)trigger.removeAttribute('aria-invalid');
   const description=select.getAttribute('aria-describedby');
   if(description)trigger.setAttribute('aria-describedby',description);
   else trigger.removeAttribute('aria-describedby');
   if(!popup)return;
   const options=readSelectOptions(select);
   if(options.length!==items.length||options.some((opt,i)=>
      opt.text!==items[i].text||opt.value!==items[i].value||
      opt.disabled!==items[i].disabled||opt.group!==items[i].group))close(false);
  }
  // Never use scrollIntoView here: it can scroll the enclosing modal while
  // the popover is being measured offscreen.
  function revealActiveOption(){
   const active=nodes[cursor];
   if(!popup||!active)return;
   const scroller=filter?popup.querySelector('[role="listbox"]'):popup;
   if(!scroller?.clientHeight)return;
   const top=scroller.getBoundingClientRect().top+scroller.clientTop;
   const row=active.getBoundingClientRect();
   if(row.top<top)scroller.scrollTop+=row.top-top;
   else if(row.bottom>top+scroller.clientHeight)
    scroller.scrollTop+=row.bottom-top-scroller.clientHeight;
  }
  function activate(index){
   if(index<0||items[index]?.disabled||!nodes[index])return;
   if(nodes[cursor]){
    nodes[cursor].setAttribute('aria-selected','false');
    nodes[cursor].classList.remove('is-active');
   }
   cursor=index;
   nodes[index].setAttribute('aria-selected','true');
   nodes[index].classList.add('is-active');
   (filter||trigger).setAttribute('aria-activedescendant',nodes[index].id);
   revealActiveOption();
  }
  function choose(index,focus=true){
   const item=items[index];
   if(!item||item.disabled||unavailable())return;
   const before=select.selectedIndex;
   close(focus);
   if(before!==index){
    select.value=item.value;
    if(select.selectedIndex!==index)select.selectedIndex=index;
    trigger.removeAttribute('aria-invalid');
    select.dispatchEvent(new Event('input',{bubbles:true}));
    select.dispatchEvent(new Event('change',{bubbles:true}));
   }
   sync();
  }
  function position(){
   if(!popup||disposed||!trigger.isConnected)return;
   const target=popup;
   // Floating UI determines collision/placement; audited CSS classes apply it.
   // No style attributes, CSSOM writes, or CSP exceptions are necessary.
   return lib.computePosition(trigger,target,{
    placement:'bottom-start',strategy:'absolute',
    middleware:[lib.offset(7),lib.flip({padding:9}),lib.shift({padding:9}),
     lib.size({padding:9,apply({availableHeight}){
      target.classList.toggle('aps-select-compact',availableHeight<180);
      target.classList.toggle('aps-select-medium',
       availableHeight>=180&&availableHeight<280);
     }})]
   }).then(({placement,middlewareData})=>{
    if(target!==popup||disposed)return;
    target.classList.toggle('aps-select-above',placement.startsWith('top'));
    const rect=trigger.getBoundingClientRect();
    const nearRight=rect.left+Math.max(170,rect.width)>win.innerWidth-9;
    target.classList.toggle('aps-select-end',
     nearRight||Number(middlewareData?.shift?.x||0)<-2);
   }).catch(()=>{if(target===popup){destroy();select.focus();}});
  }
  function addFilter(panel,list){
   const input=doc.createElement('input');
   filter=input;
   input.type='search';
   input.autocomplete='off';
   input.placeholder='Filter options';
   input.className='aps-select-filter';
   input.setAttribute('data-aps-search-native','');
   input.setAttribute('data-aps-input-native','');
   input.setAttribute('role','combobox');
   input.setAttribute('aria-label','Filter '+accessibleLabel(select));
   input.setAttribute('aria-controls',list.id);
   input.setAttribute('aria-expanded','true');
   input.setAttribute('aria-autocomplete','list');
   const status=doc.createElement('div');
   status.className='aps-select-count';
   status.setAttribute('role','status');
   panel.append(input,status,list);
   const keys=items.map(item=>searchKey(item.group+' '+item.text));
   const headings=list.querySelectorAll('.aps-select-group');
   let visible=items;
   function update(){
    const terms=searchKey(input.value).trim().split(/\s+/);
    visible=[];
    for(const item of items){
     const match=terms.every(term=>keys[item.index].includes(term));
     const node=nodes[item.index];
     if(node.hidden===match)node.hidden=!match;
     if(match)visible.push(item);
    }
    for(const heading of headings){
     let row=heading.nextElementSibling;
     while(row?.hidden&&row.hasAttribute('data-option-index'))row=row.nextElementSibling;
     heading.hidden=!row?.hasAttribute('data-option-index');
    }
    status.textContent=visible.length?visible.length+' of '+items.length+' options':'No matching options';
    const first=visible.find(item=>!item.disabled);
    if(first)activate(first.index);
    else{
     nodes[cursor]?.classList.remove('is-active');
     nodes[cursor]?.setAttribute('aria-selected','false');
     cursor=-1;
     input.removeAttribute('aria-activedescendant');
    }
   }
   input.addEventListener('input',event=>{
    event.stopPropagation();
    if(!event.isComposing)update();
   });
   input.addEventListener('change',event=>event.stopPropagation());
   input.addEventListener('keydown',event=>{
    event.stopPropagation();
    if(event.isComposing)return;
    if(event.key==='Tab'){close(true);return;}
    if(event.key==='Enter'){
     event.preventDefault();
     if(cursor>=0)choose(cursor);
    }
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
     event.preventDefault();
     const current=visible.findIndex(item=>item.index===cursor);
     const next=nextSelectableIndex(visible,current,event.key==='ArrowDown'?1:-1);
     if(next>=0)activate(visible[next].index);
    }
   });

  }
  function open(){
   if(disposed||unavailable()||!select.isConnected)return;
   sync();if(disposed||popup)return;
   items=readSelectOptions(select);
   const list=doc.createElement('div');
   const panel=items.length>=FILTER_THRESHOLD?doc.createElement('div'):list;
   panel.className='aps-select-listbox is-open';
   openEvents=new AbortController();
   list.id=id+'-listbox';
   list.setAttribute('role','listbox');
   list.setAttribute('aria-label',accessibleLabel(select));
   let group=null;nodes=[];
   for(const item of items){
    if(item.group&&item.group!==group){
     const heading=doc.createElement('div');
     heading.className='aps-select-group';
     heading.setAttribute('role','presentation');
     heading.textContent=item.group;list.append(heading);
    }
    group=item.group;
    const option=doc.createElement('div');
    option.className='aps-select-option';
    option.id=id+'-option-'+item.index;
    option.setAttribute('role','option');
    option.setAttribute('aria-selected','false');
    option.setAttribute('data-option-index',String(item.index));
    option.textContent=item.text;
    if(item.disabled)option.setAttribute('aria-disabled','true');
    list.append(option);nodes[item.index]=option;
   }
   list.addEventListener('pointerdown',event=>event.preventDefault(),
    {signal:openEvents.signal});
   list.addEventListener('pointermove',event=>{
    const option=event.target.closest?.('[data-option-index]');
    if(!option||event.pointerType==='touch')return;
    const index=Number(option.getAttribute('data-option-index'));
    if(index!==cursor&&!items[index]?.disabled)activate(index);
   },{signal:openEvents.signal});
   list.addEventListener('click',event=>{
    const option=event.target.closest?.('[data-option-index]');
    if(!option)return;
    // The listbox may live inside a label. Prevent the closing click from
    // reaching the label's open handler after choose() removes the popup.
    event.preventDefault();
    event.stopPropagation();
    choose(Number(option.getAttribute('data-option-index')));
   },{signal:openEvents.signal});
   if(panel!==list){
    panel.classList.add('aps-select-filtered');
    panel.setAttribute('data-aps-dark-skip','');
    addFilter(panel,list);
   }
   popup=panel;anchor.append(panel);
   stopForeground=showForegroundPopover(panel,trigger,{
    kind:'select',maxHeight:360,onDismiss:reason=>close(reason==='escape'),
    onPlaced:revealActiveOption,
    onPlacementFailure:()=>close(false)
   });
   trigger.setAttribute('aria-controls',list.id);
   trigger.setAttribute('aria-expanded','true');
   if(!stopForeground){
    stopManager=registerOpenDropdown(trigger,panel,reason=>close(reason==='escape'));
    if(!stopManager){close(false);return;}
   }
   cursor=-1;
   const selected=select.selectedIndex;
   activate(selected>=0&&!items[selected]?.disabled?
    selected:nextSelectableIndex(items,-1,1));
   if(!stopForeground){
    stopPosition=lib.autoUpdate(trigger,panel,position,{
     ancestorScroll:true,ancestorResize:true,elementResize:true,layoutShift:true
    });
    // autoUpdate performs its initial measurement synchronously.
   }
   animateOpen(panel,win);
   if(filter){
    // Focus only after top-layer placement and inherited visibility settle.
    // Never reclaim focus after the user moves on or closes the panel.
    const deadline=win.performance.now()+500;
    function focusFilter(){
     if(popup!==panel||doc.activeElement!==trigger)return;
     if(win.getComputedStyle(filter).visibility==='visible'){
      filter.focus({preventScroll:true});
     }else if(win.performance.now()<deadline)win.requestAnimationFrame(focusFilter);
    }
    win.requestAnimationFrame(focusFilter);
   }
  }
  function keydown(event){
   const key=event.key;
   if(event.isComposing)return;
   if(key==='Escape'){
    if(popup){event.preventDefault();event.stopPropagation();close(true);}
    return;
   }
   if(key==='Tab'){
    if(popup){if(cursor>=0)choose(cursor,false);else close(false);}
    return;
   }
   const printable=key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey;
   if(!['ArrowDown','ArrowUp','Home','End','Enter',' '].includes(key)&&
      !printable)return;
   if(event.altKey&&key!=='ArrowDown'&&key!=='ArrowUp')return;
   event.preventDefault();event.stopPropagation();
   const wasOpen=!!popup;if(!popup)open();
   if(filter&&printable&&key!==' '){
    filter.value+=key;
    filter.dispatchEvent(new Event('input'));
    return;
   }
   if(!popup||!wasOpen&&(key==='Enter'||key===' '))return;
   if(key==='ArrowDown'||key==='ArrowUp')
    activate(nextSelectableIndex(items,cursor,key==='ArrowDown'?1:-1));
   else if(key==='Home')activate(nextSelectableIndex(items,-1,1));
   else if(key==='End')activate(nextSelectableIndex(items,0,-1));
   else if(key==='Enter'||key===' ')choose(cursor);
   else if(printable){
    const time=Date.now();
    typed=time-typedAt>700?key:typed+key;typedAt=time;
    let index=findSelectTypeahead(items,typed,cursor);
    if(index<0&&typed.length>1&&new Set(typed.toLocaleLowerCase()).size===1)
     index=findSelectTypeahead(items,key,cursor);
    if(index>=0)activate(index);
   }
  }
  const controller={select,trigger,sync,close,destroy,get popup(){return popup;}};
  trigger.addEventListener('click',event=>{
   event.preventDefault();
   if(popup)close(true);else{trigger.focus();open();}
  },{signal:abort.signal});
  trigger.addEventListener('keydown',keydown,{signal:abort.signal});
  trigger.addEventListener('focus',sync,{signal:abort.signal});
  // Existing inline editors can focus a select before asynchronous enhancement.
  // Preserve visible keyboard focus and legacy programmatic select.focus() calls.
  select.addEventListener('focus',()=>{
   if(!disposed&&!select.disabled)trigger.focus();
  },{signal:abort.signal});
  select.addEventListener('invalid',event=>{
   event.preventDefault();trigger.setAttribute('aria-invalid','true');trigger.focus();
  },{signal:abort.signal});
  for(const label of Array.from(select.labels||[])){
   label.addEventListener('click',event=>{
    if(anchor.contains(event.target)||event.composedPath?.().includes(anchor)||
      event.target.closest?.('button,a,input,textarea,[contenteditable="true"]'))return;
    event.preventDefault();trigger.focus();open();
   },{signal:abort.signal});
  }
  const wasFocused=doc.activeElement===select;
  select.classList.add('aps-select-source');
  select.setAttribute('aria-hidden','true');select.tabIndex=-1;
  select.insertAdjacentElement('afterend',anchor);
  anchor.append(select,trigger);
  controls.set(select,controller);sync();
  if(wasFocused)trigger.focus();
  if(reopen&&select.id===reopen.id){
   const recent=Date.now()-reopen.at<=REOPEN_WINDOW_MS;reopen=null;
   if(recent&&!select.disabled){trigger.focus();open();}
  }
 }
 function offer(select){
  if(!running)return;
  const present=controls.get(select);
  if(present){present.sync();return;}
  if(!isStandardSelect(select)||pending.has(select)||failed.has(select))return;
  pending.add(select);
  void library().then(lib=>{
   pending.delete(select);
   if(running&&select.isConnected)attach(select,lib);
  }).catch(()=>{pending.delete(select);failed.add(select);});
 }
 function scan(node){
  if(node?.nodeType!==1)return;
  if(node.matches?.('select'))offer(node);
  node.querySelectorAll?.('select').forEach(offer);
 }
 const observer=new MutationObserver(records=>{
  if(!running)return;
  for(const record of records){
   if(record.type==='attributes'){
    if(record.target.tagName==='FIELDSET')scan(record.target);
    const select=record.target.closest?.('select');
    if(select)offer(select);
   }else{
    const owner=record.target.closest?.('select');
    if(owner)offer(owner);
    record.addedNodes.forEach(scan);
   }
  }
  for(const control of controls.values())
   if(!control.select.isConnected)control.destroy();
 });
 observer.observe(root,{subtree:true,childList:true,attributes:true,
  attributeFilter:['disabled','required','selected','value','label','aria-invalid','aria-describedby','multiple','size']});
 const change=event=>{
  if(event.target?.tagName==='SELECT')controls.get(event.target)?.sync();
 };
 const reset=event=>win.requestAnimationFrame?.(()=>{
  if(event.defaultPrevented)return;
  event.target.querySelectorAll?.('select').forEach(s=>{
   const control=controls.get(s);
   control?.close(false);
   control?.sync();
  });
 });
 doc.addEventListener('input',change,true);
 doc.addEventListener('change',change,true);
 doc.addEventListener('reset',reset,true);
 scan(root);
 return ()=>{
  if(!running)return;
  running=false;observer.disconnect();
  doc.removeEventListener('input',change,true);
  doc.removeEventListener('change',change,true);
  doc.removeEventListener('reset',reset,true);
  for(const control of controls.values())control.destroy();
  controls.clear();
 };
}
