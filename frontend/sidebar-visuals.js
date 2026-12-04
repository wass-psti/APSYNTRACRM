/**
 * APSYNTRA signed-workspace sidebar visual primitives.
 * All sidebar glyphs resolve through the shared Lucide registry.
 */
import {lucideIconMarkup} from './lucide-icon-system.js?v=cp-crm-icon-01';
/** @param {string} name */
export function sidebarIcon(name){
 return lucideIconMarkup(name,{className:'sidebar-svg-icon',size:19,strokeWidth:1.7,themeVariants:true,fallback:'boards'});
}
/** Minimal native compositor animation; no route hijacking, timers or graphics loop. */
let lastView=null;
let currentAnimation=null;
/** @param {HTMLElement|null} sidebar @param {string} view */
export function animateSidebarSelection(sidebar,view){
 if(!sidebar?.isConnected||typeof window==='undefined')return;
 const changed=lastView!==view;
 lastView=view;
 currentAnimation?.cancel?.();currentAnimation=null;
 if(!changed||window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return;
 const selected=sidebar.querySelector('.nav-link.active');
 if(typeof selected?.animate!=='function')return;
 currentAnimation=selected.animate([
  {opacity:.76,transform:'translate3d(-5px,0,0)'},
  {opacity:1,transform:'translate3d(0,0,0)'}
 ],{duration:190,easing:'cubic-bezier(.2,.85,.2,1)',fill:'none'});
}
/** Stop active presentation animation on sign-out or login. */
export function stopSidebarSelection(){
 currentAnimation?.cancel?.();
 currentAnimation=null;
 lastView=null;
}
