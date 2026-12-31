/** Persistent, viewport-adjacent horizontal scrollbar for ordinary Board tables.
 * Presentation only. Scroll positions are synchronized by the existing app-level
 * board scroll handler; no record data or preferences are changed.
 */
import {scheduleBoardGeometry} from './layout-frame.js';
const SCROLLERS='.aps-board-shell .board-group-scroll,.aps-board-shell .board-collapsed-rollup-scroll';
let observer=null,cancelPending=null;

export function boardHorizontalMetrics(scrollers,viewportWidth){
 const contentWidth=Math.ceil(Math.max(0,...Array.from(scrollers||[],node=>
  Number.isFinite(Number(node?.scrollWidth))?Number(node.scrollWidth):0)));
 const viewport=Math.max(0,Number(viewportWidth)||0);
 return {contentWidth,overflow:viewport>0&&contentWidth>viewport+1};
}

/** How far the widest board table can scroll, in pixels. */
export function boardHorizontalRange(scrollers){
 return Math.max(0,...Array.from(scrollers||[],node=>{
  const range=Number(node?.scrollWidth)-Number(node?.clientWidth);
  return Number.isFinite(range)?range:0;
 }));
}

/** Reattach after a full render or an incremental Board-content replacement.
 * At most one ResizeObserver stays active across navigation and redraws.
 */
export function mountBoardHorizontalRail(root){
 observer?.disconnect();
 observer=null;cancelPending?.();cancelPending=null;
 const slot=root?.querySelector?.('[data-board-horizontal-rail-slot]');
 if(!slot)return;
 const rail=slot.querySelector('[data-board-horizontal-rail]');
 const spacer=slot.querySelector('[data-board-horizontal-rail-spacer]');
 if(!rail||!spacer)return;
 const measure=()=>{
  if(!slot.isConnected)return;
  const scrollers=[...root.querySelectorAll(SCROLLERS)].filter(node=>node.isConnected);
  const viewport=slot.getBoundingClientRect().width||
   slot.parentElement?.getBoundingClientRect().width||0;
  const {overflow}=boardHorizontalMetrics(scrollers,viewport);
  // The end of the rail and the widest group remain exactly aligned.
  const range=boardHorizontalRange(scrollers);
  const width=Math.max(0,Math.ceil(rail.clientWidth+range))+'px';
  const active=scrollers.find(node=>node.scrollLeft>0)||scrollers[0];
  const left=active?.scrollLeft;
  const railLeft=rail.scrollLeft;
  return ()=>{
   if(!slot.isConnected)return;
   if(spacer.style.width!==width)spacer.style.width=width;
   slot.classList.toggle('is-scrollable',overflow);
   slot.closest('.aps-board-shell')?.classList.toggle('mb-rail-shown',overflow);
   if(left!==undefined&&Math.abs(railLeft-left)>1)rail.scrollLeft=left;
  };
 };
 const update=()=>{cancelPending=scheduleBoardGeometry(root.ownerDocument.defaultView,slot,measure);};
 update();
 if(typeof ResizeObserver!=='undefined'){
  observer=new ResizeObserver(update);
  if(slot.parentElement)observer.observe(slot.parentElement);
  const first=root.querySelector(SCROLLERS);
  if(first)observer.observe(first.querySelector('table')||first);
 }
}
