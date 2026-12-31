/** APSYNTRA CRM board/application loading presentation.
 * The existing signed board loader controls mount/unmount; no artificial delay,
 * progress percentage or third-party renderer.
 */
const escapeText=value=>String(value??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

/** The one-line A, identical to the startup splash in index.html. */
const loadingMark='<div class="aps-init-mark" aria-hidden="true">'+
 '<span class="aps-init-stroke aps-init-violet"><i></i></span>'+
 '<span class="aps-init-stroke aps-init-mint"><i></i></span>'+
 '<span class="aps-init-stroke aps-init-blue"><i></i></span>'+
 '<span class="aps-init-hop"></span></div>';

/** One brand-neutral splash for boards and every application. */
export function renderBoardLoading({hidden=false,lowPower=false}={}){
 return `<div class="apx-loader" role="status" aria-live="polite" aria-atomic="true"
  data-paused="${hidden?'true':'false'}" data-quality="${lowPower?'low':'full'}">
  <div class="apx-loader__inner">
   ${loadingMark}
   <p class="apx-loader__title">APSYNTRA <span>CRM</span></p>
   <p class="apx-loader__sub">Loading your workspace…</p>
  </div>
 </div>`;
}

/** Application hosts show the shared splash while their own files are fetched. */
export function showApplicationLoading(container){
 container.innerHTML=renderBoardLoading({hidden:globalThis.document?.hidden===true});
}

/** Keep every splash on one clock. A redraw, or the hand-over from the startup
 * splash to an application, continues the loop instead of restarting the drawing.
 */
export function keepLoadingMotionContinuous(doc=globalThis.document){
 if(typeof doc?.getAnimations!=='function')return;
 const isMark=animation=>String(animation.animationName||'').startsWith('aps-a-');
 let epoch=doc.getAnimations().find(isMark)?.startTime??null;
 doc.addEventListener('animationstart',event=>{
  if(!String(event.animationName||'').startsWith('aps-a-'))return;
  for(const animation of event.target.getAnimations({subtree:true})){
   if(!isMark(animation)||animation.playState!=='running'||animation.startTime===null)continue;
   if(epoch===null)epoch=animation.startTime;
   else if(animation.startTime!==epoch)animation.startTime=epoch;
  }
 });
}
keepLoadingMotionContinuous();

export function renderBoardLoadingError(message,{application='Board'}={}){
 const title=application==='TimeTracker'?'TimeTracker':'Board';
 return `<section class="panel aps-board-loading-error" role="alert" aria-live="assertive">
  <span class="aps-board-loading-error-symbol" aria-hidden="true">!</span>
  <div><h2>${title} unavailable</h2>
   <p>${escapeText(message||'Unable to access this workspace.')}</p>
   <a class="secondary" href="#/boards">Back to boards</a></div>
 </section>`;
}

/** A single already-existing document visibility handler owns this toggle.
 * Detached loading markup has no event listeners or GPU resources to dispose.
 */
export function setBoardLoadingVisibility(root,hidden=false){
 const panel=root?.querySelector?.('.apx-loader');
 if(panel)panel.dataset.paused=hidden?'true':'false';
}
