import {renderBoardLoading} from './board/presentation/loading.js?v=cp-crm-splash-02';
// Presentation only: callers retain the existing signed scope and route guards.
export const coordinatedApplication = key => key === 'project-leads' || key === 'intracom';

export function applicationFirstRenderFrame(markup, label) {
 return '<div class="aps-first-render-frame" data-app-first-render="pending">'+
  '<div class="aps-first-render-status" aria-label="Opening '+label+'">'+renderBoardLoading()+'</div>'+
  '<div class="aps-first-render-content" inert aria-hidden="true">'+markup+'</div></div>';
}

const entryTimers=new WeakMap();

export function revealApplicationEntry(host, outcome = 'ready') {
 const frame=host?.closest('.aps-first-render-frame');
 if(!host?.isConnected||frame?.dataset.appFirstRender!=='pending')return false;
 const view=host.ownerDocument.defaultView;
 view.clearTimeout(entryTimers.get(host));
 entryTimers.delete(host);
 const content=frame.querySelector('.aps-first-render-content');
 frame.dataset.appFirstRender=outcome;
 frame.querySelector('.aps-first-render-status')?.remove();
 content.inert=false;
 content.removeAttribute('aria-hidden');
 return true;
}

const observedEntries = new WeakSet();
export function observeApplicationEntry(host, ready) {
 if(!host||observedEntries.has(host))return;
 observedEntries.add(host);
 const view=host.ownerDocument.defaultView;
 entryTimers.set(host,view.setTimeout(()=>{
  const status=host.closest('.aps-first-render-frame')?.querySelector('.aps-first-render-status');
  if(!host.isConnected||!status)return;
  const retry=host.ownerDocument.createElement('button');
  retry.type='button';
  retry.className='secondary';
  retry.textContent='Reload application';
  retry.addEventListener('click',()=>view.location.reload(),{once:true});
  status.setAttribute('role','status');
  status.replaceChildren('This application is taking longer than expected.',retry);
 },20000));
 void ready.then(mounted=>{if(!mounted)revealApplicationEntry(host,'unavailable');});
}

// Keep the app row, toggle, surrounding sidebar, and scroll container mounted.
export function patchApplicationSections(sidebar, key, markup) {
 const group=sidebar?.querySelector('[data-sidebar-app-group="'+key+'"]');
 if(!group)return false;
 const template=sidebar.ownerDocument.createElement('template');
 template.innerHTML=markup;
 const next=template.content.firstElementChild;
 const list=group.querySelector('.aps-sidebar-app-sections');
 const incoming=next?.querySelector('.aps-sidebar-app-sections');
 if(!list||!incoming)return false;
 const changes=list.innerHTML!==incoming.innerHTML;
 const deferred=next.hasAttribute('data-sidebar-app-deferred');
 if(changes){
  const active=sidebar.ownerDocument.activeElement;
  const focusKey=list.contains(active)?active.dataset.sidebarFocus:null;
  const scroll=sidebar.querySelector('.sidebar-nav-scroll');
  const top=scroll?.scrollTop;
  list.replaceChildren(...incoming.childNodes);
  if(focusKey){
   const target=[...list.querySelectorAll('[data-sidebar-focus]')]
    .find(node=>node.dataset.sidebarFocus===focusKey&&!node.closest('[hidden]'));
   (target||group.querySelector('[data-sidebar-app-toggle]'))?.focus({preventScroll:true});
  }
  if(scroll)scroll.scrollTop=top;
 }
 group.toggleAttribute('data-sidebar-app-deferred',deferred);
 const parent=group.querySelector('.aps-sidebar-app-row > .nav-link');
 const onParent=next.querySelector('.aps-sidebar-app-row > .nav-link')?.getAttribute('aria-current');
 if(onParent)parent?.setAttribute('aria-current',onParent);
 else parent?.removeAttribute('aria-current');
 return true;
}
