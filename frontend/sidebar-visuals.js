/**
 * APSYNTRA sidebar presentation uses the shared, pinned Lucide 0.456.0 registry.
 * Existing semantic names remain aliases so route and business logic are unchanged.
 */
import {LUCIDE_ICON_NAMES,lucideMarkup} from './lucide-icons.js?v=cp-crm-icon-01d-20261204';

const SIDEBAR_ICON_ALIASES=Object.freeze({
  overview:'layout-dashboard', boards:'columns-3', ticket:'ticket',
  fueltrans:'headset', orders:'clipboard-list', clock:'clock',
  finance:'wallet', fueltrack:'fuel', tradelink:'link', paseo:'map-pin',
  talkbox:'message-square', materials:'package-search', foundation:'building-2',
  security:'shield-check', roles:'users', users:'users', settings:'settings',
  acceptance:'circle-check', recent:'list', logout:'log-out', chevron:'chevron-right'
});

export function sidebarIconName(name){
  const value=String(name||'');
  const canonical=Object.hasOwn(SIDEBAR_ICON_ALIASES,value)?SIDEBAR_ICON_ALIASES[value]:value;
  return LUCIDE_ICON_NAMES.includes(canonical)?canonical:'columns-3';
}

/** Render canonical Lucide geometry at the existing sidebar dimensions. */
export function sidebarIcon(name){
  const canonical=sidebarIconName(name);
  return '<svg class="sidebar-svg-icon lucide lucide-'+canonical+
    '" data-lucide-icon="'+canonical+'" viewBox="0 0 24 24" width="19" height="19" '+
    'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '+
    'stroke-linejoin="round" aria-hidden="true" focusable="false">'+
    lucideMarkup(canonical)+'</svg>';
}

/** Minimal native compositor animation; no route hijacking, timers or graphics loop. */
let lastView=null;
let currentAnimation=null;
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
export function stopSidebarSelection(){
  currentAnimation?.cancel?.();
  currentAnimation=null;
  lastView=null;
}
