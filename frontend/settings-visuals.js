import {lucideMarkup} from './lucide-icons.js?v=cp-chatroom-01a-20261207';
import {mountAppearance} from './global-search-react-host.js';

const registry = {settings:'settings',palette:'sliders-horizontal',shield:'shield-check',user:'user',
 email:'at-sign',check:'check',building:'building-2',logout:'log-out',activity:'activity'};
const iconPaths=Object.freeze({
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
 fingerprint:'<path d="M7 9a5 5 0 0 1 10 0v3M4 10a8 8 0 0 1 16 0v3M10 9a2 2 0 0 1 4 0v6M7 13v2a9 9 0 0 1-2 5M17 15c0 2 .5 3 2 4M10 19l-1 2M14 19l1 2"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
});
/** @param {keyof typeof iconPaths} kind */
export function settingsIcon(kind){
 return '<svg class="settings-icon" viewBox="0 0 24 24" width="20" height="20" '+
  'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" '+
  'stroke-linejoin="round" aria-hidden="true" focusable="false">'+
  (Object.hasOwn(iconPaths,kind)?iconPaths[kind]:lucideMarkup(Object.hasOwn(registry,kind)?registry[kind]:'shield-check'))+'</svg>';
}

let current;
export function stopSettingsMotion(){
 current?.events.abort();
 current?.appearance?.dispose();
 current=null;
}

// Jump to existing forms without remounting them or clearing unsaved edits.
export function mountSettingsMotion(node,view){
 if(current?.node===node&&node)return;
 stopSettingsMotion();
 if(view!=='settings'||!node?.querySelector)return;
 const session={node,events:new AbortController()};
 current=session;
 const index=node.querySelector('.settings-index');
 if(!index)return;
 function highlight(id){
  for(const button of index.querySelectorAll('button')){
   if(button.dataset.settingsGo===id)button.setAttribute('aria-current','location');
   else button.removeAttribute('aria-current');
  }
 }
 highlight('account-profile');
 const {signal}=session.events;
 index.addEventListener('click',event=>{
  const button=event.target.closest('[data-settings-go]');
  if(!button)return;
  const section=node.querySelector('#'+button.dataset.settingsGo);
  if(!section)return;
  if(section.tagName==='DETAILS')section.open=true;
  section.tabIndex=-1;
  section.focus({preventScroll:true});
  section.scrollIntoView({block:'nearest'});
 },{signal});
 node.addEventListener('focusin',event=>{
  const section=event.target.closest('.account-card,.account-diagnostics');
  if(section)highlight(section.id);
 },{signal});
 const slot=node.querySelector('[data-appearance-root]');
 const container=document.createElement('div');
 mountAppearance(container,{onChoose:theme=>{
  node.dispatchEvent(new CustomEvent('apsyntra:appearance',{detail:theme,bubbles:true}));
 }}).then(async host=>{
  if(session!==current){host.dispose();return;}
  session.appearance=host;
  if(await host.ready&&current===session)slot.replaceChildren(container);
 }).catch(()=>{ /* The existing account menu remains available on bundle failure. */ });
}
