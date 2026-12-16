import {boardGroupItemTerm} from './group-counts.js';
import {gridXlsx} from './activity-export.js';
import {avatarImageMarkup} from '../../profile-avatar.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={dots:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',open:'<path d="M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7"/>',tab:'<rect x="3" y="4" width="15" height="15" rx="2"/><path d="M3 8h15m2 5v8m-4-4h8"/>',link:'<path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2"/>',move:'<path d="M3 12h17m-6-6 6 6-6 6"/>',copy:'<rect x="8" y="3" width="12" height="15" rx="2"/><path d="M16 21H6a2 2 0 0 1-2-2V7"/>',plus:'<path d="M12 4v16M4 12h16"/>',sub:'<rect x="3" y="3" width="9" height="6" rx="1"/><rect x="12" y="15" width="9" height="6" rx="1"/><path d="M7 9v9h5"/>',convert:'<path d="M4 4h8a5 5 0 0 1 5 5v11m-5-5 5 5 5-5"/>',apps:'<path d="M4 4h6a3 3 0 1 1 6 0h4v6a3 3 0 1 0 0 6v4h-6a3 3 0 1 0-6 0H4v-6a3 3 0 1 0 0-6z"/>',archive:'<rect x="4" y="3" width="16" height="5" rx="1"/><path d="M6 8v13h12V8m-9 4h6"/>',trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',right:'<path d="m9 5 7 7-7 7"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',person:'<circle cx="10" cy="7" r="3"/><path d="M3 20v-2a7 7 0 0 1 14 0v2m3-10v6m-3-3h6"/>',excel:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m6 8 6 8m0-8-6 8m8-8h4m-4 4h4"/>',home:'<path d="m3 11 9-8 9 8v10h-6v-7H9v7H3z"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',clip:'<path d="M8 15V6a4 4 0 0 1 8 0v12a5 5 0 0 1-10 0V8m4 0v9a1 1 0 0 0 2 0V7"/>',smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14q4 5 8 0M8 9h.1M16 9h.1"/>',spark:'<path d="m4 20 4-1 12-12-3-3L5 16zM4 3v6M1 6h6m14 8v6m-3-3h6"/>',feedback:'<path d="M20 11a8 8 0 0 1-8 8 8 8 0 0 1-3-.6L4 20l1.6-5A8 8 0 1 1 20 11Z"/><path d="m9 11 3 3 3-3"/>'};
export const itemIcon=(name)=>`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||''}</svg>`;
const unavailable='Not available in the current authorized board implementation';
export function itemMenuMarkup({label='Item',drawer=false,archive=false,remove=false,exportUpdates=false,subitems=false}={}){
 const noun=boardGroupItemTerm(label,1),lower=noun.toLocaleLowerCase();
 const row=(key,text,icon,enabled=true,sub=false)=>`<button type="button" role="menuitem" data-mb129-action="${key}" ${sub?'aria-haspopup="menu" aria-expanded="false"':''} ${enabled?'':`aria-disabled="true" title="${unavailable}"`}>${itemIcon(icon)}<span>${esc(text)}</span>${sub?itemIcon('right'):''}</button>`;
 const move=row('move','Move to','move',true,true),link=row('link',`Copy ${noun} link`,'link'),end=row('archive','Archive','archive',archive)+row('delete','Delete','trash',remove);
 return drawer?row('members','Manage subscribers','person')+'<hr>'+row('export','Export updates to Excel','excel',exportUpdates)+'<hr>'+move+link+'<hr>'+end:row('open',`Open ${noun}`,'open')+row('tab','Open in new tab','tab')+'<hr>'+link+move+row('duplicate','Duplicate','copy',true,true)+row('below',`Create new ${lower} below`,'plus',false)+'<hr>'+row('subitem','Add subitem','sub',subitems)+row('convert','Convert to subitem','convert',true,true)+'<hr>'+row('apps','Apps','apps',false,true)+'<hr>'+end;
}
export function itemMenuPosition(anchor,size,viewport,{side='below'}={}){
 const clamp=(n,min,max)=>Math.max(min,Math.min(n,Math.max(min,max)));
 const x=side==='left'?anchor.right-size.width-24:side==='child-right'?anchor.right-4:anchor.left;
 const left=side==='child-right'&&x+size.width>viewport.width-8?anchor.left-size.width+4:x;
 const y=side==='child-right'?anchor.top:side==='left'?anchor.top+8:anchor.bottom+4;
 return {left:clamp(left,8,viewport.width-size.width-8),top:clamp(y,8,viewport.height-size.height-8)};
}
let active=null;
export function closeItemMenu(){active?.close();}
export function openItemMenu(trigger,{label,drawer=false,archive=false,remove=false,exportUpdates=false,subitems=false,authorized,onAction}={}){
 if(trigger?.getAttribute('aria-expanded')==='true'){closeItemMenu();return;}closeItemMenu();if(!trigger?.isConnected||!authorized?.())return;
 const doc=trigger.ownerDocument,win=doc.defaultView,abort=new AbortController(),signal=abort.signal;
 const host=doc.createElement('div');host.className='mb129-menu'+(drawer?' mb131-drawer-menu':'');host.setAttribute('role','menu');host.setAttribute('popover','manual');host.innerHTML=itemMenuMarkup({label,drawer,archive,remove,exportUpdates,subitems});doc.body.append(host);
 let child=null,parent=null;const clearChild=()=>{child?.remove();child=null;parent?.setAttribute('aria-expanded','false');parent=null;};
 const close=()=>{clearChild();host.remove();trigger.setAttribute('aria-expanded','false');abort.abort();if(active?.close===close)active=null;};active={close};
 const place=(node,rect,side)=>{const p=itemMenuPosition(rect,{width:node.offsetWidth,height:node.offsetHeight},{width:win.innerWidth,height:win.innerHeight},{side});node.style.left=p.left+'px';node.style.top=p.top+'px';};
 try{host.showPopover();}catch{close();return;}trigger.setAttribute('aria-expanded','true');place(host,trigger.getBoundingClientRect(),drawer?'left':'below');
 const show=(b,focus=false)=>{if(parent===b){if(focus)child?.querySelector('button')?.focus();return;}clearChild();const labels={move:['Move to group','Move to board'],duplicate:[`Duplicate ${boardGroupItemTerm(label,1).toLocaleLowerCase()}`,`Duplicate ${boardGroupItemTerm(label,1).toLocaleLowerCase()} & updates`],convert:['Convert to subitem']}[b.dataset.mb129Action];if(!labels)return;parent=b;b.setAttribute('aria-expanded','true');child=doc.createElement('div');child.className='mb129-menu mb129-child';child.setAttribute('popover','manual');child.setAttribute('role','menu');child.innerHTML=labels.map(v=>`<button type="button" role="menuitem" aria-disabled="true" title="${unavailable}"><span>${esc(v)}</span></button>`).join('');doc.body.append(child);try{child.showPopover();}catch{clearChild();return;}place(child,host.getBoundingClientRect().width?{left:host.getBoundingClientRect().left,right:host.getBoundingClientRect().right,top:b.getBoundingClientRect().top,bottom:b.getBoundingClientRect().bottom}:b.getBoundingClientRect(),'child-right');if(focus)child.querySelector('button')?.focus();};
 host.addEventListener('pointerover',ev=>{const b=ev.target.closest('button');if(!b)return;if(b.getAttribute('aria-haspopup')==='menu'&&b.getAttribute('aria-disabled')!=='true')show(b);else clearChild();},{signal});
 host.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;ev.preventDefault();ev.stopPropagation();if(!authorized()){close();return;}if(b.getAttribute('aria-disabled')==='true')return;if(b.getAttribute('aria-haspopup')==='menu'){show(b,true);return;}const key=b.dataset.mb129Action;close();onAction?.(key);},{signal});
 doc.addEventListener('pointerdown',ev=>{if(!host.contains(ev.target)&&!child?.contains(ev.target)&&!trigger.contains(ev.target))close();},{capture:true,signal});
 doc.addEventListener('keydown',ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();if(child){const p=parent;clearChild();p?.focus();}else{close();trigger.focus();}return;}const node=child?.contains(ev.target)?child:host;if(!node.contains(ev.target))return;if(ev.key==='ArrowLeft'&&node===child){ev.preventDefault();const p=parent;clearChild();p?.focus();return;}if(ev.key==='ArrowRight'&&node===host&&ev.target.getAttribute('aria-haspopup')==='menu'){ev.preventDefault();show(ev.target,true);}if(['ArrowDown','ArrowUp'].includes(ev.key)){ev.preventDefault();const options=[...node.querySelectorAll('button')],i=options.indexOf(doc.activeElement);options[(i+(ev.key==='ArrowDown'?1:-1)+options.length)%options.length]?.focus();}},{capture:true,signal});
 doc.addEventListener('scroll',ev=>{if(!host.contains(ev.target)&&!child?.contains(ev.target))close();},{capture:true,signal});win.addEventListener('resize',close,{signal});host.querySelector('button')?.focus({preventScroll:true});
}
export function rowMenuButton(id,title){return `<button type="button" class="mb129-row-key" data-mb129-row-key="${esc(id)}" aria-label="Options for ${esc(title)}" aria-haspopup="menu" aria-expanded="false">${itemIcon('dots')}</button>`;}
export function installItemRowMenu(root,{getOptions,open,enabled=()=>true}){
 const doc=root.ownerDocument,win=doc.defaultView,button=doc.createElement('button');button.type='button';button.className='mb129-row-float';button.hidden=true;button.tabIndex=-1;button.innerHTML=itemIcon('dots');button.setAttribute('aria-haspopup','menu');doc.body.append(button);let row=null;
 // Resolve at most once per rendered frame; do not retain authorization across
 // a click. Geometry reads precede writes, including the direct-entry gutter.
 let pending=null,frame=null;
 const cancel=()=>{if(frame!==null)win.cancelAnimationFrame?.(frame);frame=null;pending=null;};
 const hide=()=>{if(!button.hidden)button.hidden=true;row?.classList.remove('mb129-hover');row=null;};
 const reset=()=>{cancel();closeItemMenu();hide();};
 const rowSelector='tr[data-bulk-row]';
 const resolve=({target,clientX,clientY})=>{
  if(button.getAttribute('aria-expanded')==='true')return;
  if(!enabled()||(!button.contains(target)&&!root.contains(target))){hide();return;}
  let next=button.contains(target)?row:target.closest?.(rowSelector),r,p;
  if(!next&&win.innerWidth>700&&clientX+30<win.innerWidth){
   const candidate=doc.elementFromPoint(clientX+30,clientY)?.closest(rowSelector);
   const grid=candidate?.closest('.mb-board-grid');
   if(grid&&target.contains?.(grid)){
    p=grid.getBoundingClientRect();
    if(p.left>=32&&clientX>=p.left-30&&clientX<p.left){
     r=candidate.getBoundingClientRect();
     if(clientY>=r.top&&clientY<r.bottom)next=candidate;
    }
   }
  }
  if(!next?.isConnected||!root.contains(next)){hide();return;}
  const key=next.querySelector('[data-mb129-row-key]');
  if(!key||!getOptions(next.dataset.bulkRow)){hide();return;}
  r??=next.getBoundingClientRect();p??=next.closest('.mb-board-grid')?.getBoundingClientRect();
  if(!p||!r.height||p.left<32||r.bottom<0||r.top>win.innerHeight){hide();return;}
  if(row!==next){hide();row=next;row.classList.add('mb129-hover');}
  const label=key.getAttribute('aria-label'),left=(p.left-28)+'px',top=(r.top+(r.height-24)/2)+'px';
  if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
  if(button.style.left!==left)button.style.left=left;
  if(button.style.top!==top)button.style.top=top;
  if(button.hidden)button.hidden=false;
 };
 const flush=()=>{frame=null;const event=pending;pending=null;if(event)resolve(event);};
 doc.addEventListener('pointermove',ev=>{
  if(button.getAttribute('aria-expanded')==='true')return;
  // Avoid hit-testing other applications and empty space on every mouse event.
  if(!enabled()||(!root.contains(ev.target)&&!button.contains(ev.target))){cancel();hide();return;}
  if(ev.pointerType==='touch'){cancel();hide();return;}
  pending={target:ev.target,clientX:ev.clientX,clientY:ev.clientY};
  if(frame!==null)return;
  if(typeof win.requestAnimationFrame==='function')frame=win.requestAnimationFrame(flush);
  else flush();
 },{passive:true});
 button.addEventListener('click',()=>{if(row?.isConnected)open(button,row.dataset.bulkRow);});root.addEventListener('click',ev=>{const b=ev.target.closest?.('[data-mb129-row-key]');if(b){ev.preventDefault();open(b,b.dataset.mb129RowKey);}});
 doc.addEventListener('scroll',ev=>{if(ev.target.closest?.('.mb129-menu'))return;reset();},{capture:true,passive:true});
 win.addEventListener('resize',()=>{cancel();hide();});
 return {reset};
}
const avatar=p=>`<span class="mb129-avatar">${p?avatarImageMarkup(p.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase(),{path:p.avatarPath,userId:p.id}):itemIcon('person')}</span>`;
export function itemDrawerMarkup({item,person,editable=false,collaboration,summary=''}){
 const verified=collaboration?.status==='VERIFIED_READ';const updates=verified?collaboration.updates||[]:[];const files=verified?collaboration.files||[]:[];
 const canPost=editable&&verified&&collaboration?.canPost===true;
 const composer=canPost?`<form class="mb129-composer r142-composer" data-r142-update-form><textarea name="body" maxlength="5000" placeholder="Write an update" aria-label="Write an update" required></textarea><div><button type="submit" data-r142-post disabled>Post update</button></div><p data-r142-update-status role="status"></p></form>`:`<div class="mb129-composer" title="Update posting is unavailable in this signed board session"><textarea disabled placeholder="Write an update" aria-label="Update posting unavailable"></textarea><div><button disabled aria-label="Mention">@</button><button disabled aria-label="Attach file">${itemIcon('clip')}</button><button disabled aria-label="Emoji">${itemIcon('smile')}</button><button disabled aria-label="AI writing assistance unavailable">${itemIcon('spark')}</button></div></div>`;
 const status=collaboration?.status==='ERROR'?'Authorized updates could not be loaded.':'Updates are not enabled for this signed board session.';
 const empty=`<div class="mb129-empty"><svg width="128" height="128" viewBox="0 0 128 128" aria-hidden="true"><rect x="20" y="0" width="108" height="53" rx="6" fill="#ccdcff"/><path d="m104 51 13 15V51" fill="#ccdcff"/><path d="M30 21h27m-27 11h36" stroke="#374a7b" stroke-width="2"/><rect x="80" y="9" width="36" height="35" rx="3" fill="white"/><path d="m83 41 9-12 7 7 9-11 6 16" fill="#ccdcff"/><circle cx="89" cy="18" r="4" fill="#ccdcff"/><rect x="0" y="64" width="76" height="64" rx="5" fill="#6258ff"/><path d="M13 82h44m-44 9h35m-35 10h22" stroke="#c3bcff" stroke-width="1.5"/><circle cx="56" cy="109" r="10" fill="#ffcb00"/><path d="M51 109q5 7 10 0" stroke="#323338" fill="none"/></svg><strong>No updates yet</strong><p>Share progress, mention a teammate,<br>or upload a file to get things moving</p></div>`;
 return `<aside class="board-item-drawer mb129-drawer" data-aps-input-native data-aps-search-native role="dialog" aria-modal="true" aria-label="Item details"><header class="mb129-header"><button type="button" data-mb129-close aria-label="Close" data-aps-board-tip="Close">${itemIcon('close')}</button><input type="text" data-aps-input-native data-mb129-title aria-label="Item title" maxlength="240" value="${esc(item.title||'Untitled')}" ${editable?'':'readonly'}><button type="button" data-mb129-members aria-label="Item Members" data-aps-board-tip="${person?esc(person.name):'Item Members'}" data-aps-board-tip-side="top">${avatar(person)}</button><span class="mb131-header-separator" aria-hidden="true"></span><button type="button" disabled title="Feedback unavailable" aria-label="Give feedback">${itemIcon('feedback')}</button><button type="button" data-mb129-drawer-menu aria-label="Item options" aria-haspopup="menu" aria-expanded="false">${itemIcon('dots')}</button></header><div class="mb129-title-status" role="status" hidden></div><nav class="mb129-tabs" role="tablist">${[['updates','Updates'],['files','Files'],['activity','Activity Log']].map(([k,v])=>`<button type="button" role="tab" aria-selected="${k==='updates'}" data-mb129-tab="${k}">${k==='updates'?itemIcon('home'):''}${v}</button>`).join('')}<span class="mb131-tab-add" tabindex="0" data-aps-board-tip="Additional item views are unavailable" aria-label="Additional item views unavailable">${itemIcon('plus')}</span></nav><div class="mb129-content"><section data-mb129-page="updates"><div class="mb129-update-tools"><button type="button" disabled title="Update via email is unavailable">${itemIcon('mail')} Update via email</button><button type="button" disabled title="Feedback is unavailable">${itemIcon('feedback')} Give feedback</button></div>${composer}${verified&&collaboration?.hasMore?'<p class="mb129-notice">Showing latest 50 updates.</p>':''}${verified?`<ul class="mb129-events" data-r142-update-list>${updates.map(u=>`<li>${esc(u.body)}<small>${esc(u.createdAt)}</small></li>`).join('')}</ul>${updates.length?'':`<div data-r142-empty>${empty.replace('Share progress, mention a teammate,<br>or upload a file to get things moving','Share a text update to get things moving')}</div>`}`:empty.replace('No updates yet','Updates unavailable').replace('Share progress, mention a teammate,<br>or upload a file to get things moving',esc(status))}</section><section data-mb129-page="files" hidden>${verified&&collaboration?.filesAvailable!==false?(files.length?`<ul class="mb129-events">${files.map(f=>`<li>${esc(f.name)}<small>${f.bytes} bytes</small></li>`).join('')}</ul>`:'<p class="mb129-notice">No authorized files returned.</p>'):'<p class="mb129-notice">File metadata is unavailable for this session.</p>'}</section><section data-mb129-page="activity" hidden><p class="mb129-notice" data-mb129-activity>Loading item activity…</p><details class="mb129-summary"><summary>Item details</summary>${summary}</details></section></div></aside>`;
}
export function itemActivityRows(events,itemId){return (Array.isArray(events)?events:[]).filter(r=>r?.entity_type==='item'&&String(r.entity_id)===itemId);}
export function membersMarkup(people,assignedId){const assigned=people.find(p=>p.id===assignedId);return `<div class="mb129-members-backdrop"><section class="mb129-members" data-aps-input-native data-aps-search-native role="dialog" aria-modal="true" aria-label="Item Members"><button class="mb129-members-close" data-mb129-members-close aria-label="Close">${itemIcon('close')}</button><h2>Item Members</h2><input type="search" data-mb129-member-search placeholder="Search by name or email" aria-label="Search verified board members by name" autocomplete="off"><div class="mb129-member-list" hidden><strong>People</strong>${people.map(p=>`<button type="button" data-mb129-person="${esc(p.id)}" data-mb129-name="${esc(p.name.toLocaleLowerCase())}">${avatar(p)}<span>${esc(p.name)} <span class="mb131-person-role">(${esc(p.role)})</span></span></button>`).join('')}<p data-mb129-no-people hidden>No results found</p><strong class="mb131-teams-heading">Teams</strong><p class="mb131-team-note">Team membership search is unavailable.</p></div>${assigned?`<button type="button" class="mb129-assigned" data-mb129-person="${esc(assigned.id)}">${avatar(assigned)}<span>${esc(assigned.name)} <span class="mb131-person-role">| Assigned user</span></span></button>`:''}<p class="mb129-member-note">Item subscriber membership is unavailable. Search displays verified board members only; no membership changes are made.</p></section></div>`;}

/** Export only the exact signed item update window, not arbitrary board content. */
export function itemUpdatesXlsx(collaboration){
 if(collaboration?.status!=='VERIFIED_READ'||!Array.isArray(collaboration.updates))throw new Error('Authorized updates are unavailable.');
 return gridXlsx([['Update','Created at'],...collaboration.updates.map(u=>[u.body,u.createdAt])],'Item updates');
}

/** Match the visible board workspace, rather than including the global sidebar. */
export function itemDrawerWidth(boardWidth,viewportWidth){
 const viewport=Math.max(0,Number(viewportWidth)||0);
 if(viewport<=800)return viewport;
 const available=Math.min(viewport,Math.max(0,Number(boardWidth)||viewport));
 return Math.min(viewport,Math.max(Math.min(480,available),Math.round(available*0.5165)));
}
export function bindItemDrawerWidth(host,board){
 const win=host.ownerDocument.defaultView;
 const header=board?.querySelector?.(':scope > .topbar');
 const update=()=>{
  host.style.setProperty('--mb132-drawer-width',itemDrawerWidth(board?.getBoundingClientRect().width,win.innerWidth)+'px');
  if(header){
   const {bottom}=header.getBoundingClientRect();
   const top=Math.min(Math.max(0,win.innerHeight-1),Math.max(0,Math.ceil(bottom)||0));
   host.style.setProperty('--mb133-drawer-top',top+'px');
  }
 };
 update();const observer=board&&win.ResizeObserver?new win.ResizeObserver(update):null;
 observer?.observe(board);if(header)observer?.observe(header);
 win.addEventListener('resize',update);
 if(header)win.addEventListener('scroll',update,true);
 return ()=>{observer?.disconnect();if(header)win.removeEventListener('scroll',update,true);win.removeEventListener('resize',update);};
}
