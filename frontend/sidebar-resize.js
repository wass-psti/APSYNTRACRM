// A presentation preference only. No application data, roles, or shared order are written.
const MIN=220;
const MAX=380;
const WIDTH_STEP=4;
const MIN_CONTENT=530;
const KEY='aps.crm.sidebar-width.v1:';

export function sidebarWidthBounds(shellWidth){
 return {min:MIN,max:Math.max(280,Math.min(MAX,Math.floor(Math.min(shellWidth*.34,shellWidth-MIN_CONTENT)/WIDTH_STEP)*WIDTH_STEP))};
}

export function createSidebarResize(host){
 const win=host.ownerDocument.defaultView;
 const desktop=win.matchMedia('(min-width:811px)');
 const handle=host.ownerDocument.createElement('div');
 handle.className='aps-sidebar-resize';
 handle.hidden=true;
 handle.tabIndex=0;
 handle.setAttribute('role','separator');
 handle.setAttribute('aria-label','Sidebar width');
 handle.setAttribute('aria-orientation','vertical');
 handle.setAttribute('aria-controls','sidebar-navigation-content');
 handle.title='Drag to resize. Double-click to reset.';
 let shell=null,rail=null,key=null,desired=null,drag=null,frame=0,lastGeometry=null;
 const width=()=>Math.round(rail?.getBoundingClientRect().width??0);
 const active=()=>desktop.matches&&shell?.isConnected&&rail?.isConnected&&
   !shell.classList.contains('sidebar-user-collapsed');
 const clamp=value=>{
   const {min,max}=sidebarWidthBounds(shell.clientWidth);
   return Math.max(min,Math.min(max,Math.round(value/WIDTH_STEP)*WIDTH_STEP));
 };
 function read(){
  try{
   const saved=Number(win.localStorage.getItem(key));
   return Number.isInteger(saved)&&saved>=MIN&&saved<=MAX?saved:null;
  }catch{return null;}
 }
 function save(){
  if(!key)return;
  try{
   if(desired===null)win.localStorage.removeItem(key);
   else win.localStorage.setItem(key,String(desired));
  }catch{/* This session still supports resizing without storage access. */}
 }
 function paint(){
  if(!active()){if(!handle.hidden)handle.hidden=true;return;}
  const custom=drag?.value??desired;
  const next=custom===null?null:clamp(custom);
  if(next!==null){if(shell.dataset.sidebarWidthCustom!==String(next))shell.dataset.sidebarWidthCustom=String(next);}
  else delete shell.dataset.sidebarWidthCustom;
  const boundary=rail.getBoundingClientRect();
  const {min,max}=sidebarWidthBounds(shell.clientWidth);
  const set=(key,value)=>{if(handle.getAttribute(key)!==value)handle.setAttribute(key,value);};
  set('aria-valuemin',String(Math.min(min,Math.round(boundary.width))));
  set('aria-valuemax',String(Math.max(max,Math.round(boundary.width))));
  set('aria-valuenow',String(Math.round(boundary.width)));
  set('aria-valuetext',Math.round(boundary.width)+' pixels');
  if(handle.hidden)handle.hidden=false;
 }
 function end(commit){
  if(!drag)return;
  const ended=drag;drag=null;
  if(frame){win.cancelAnimationFrame(frame);frame=0;}
  shell?.removeAttribute('data-sidebar-resizing');
  if(handle.hasPointerCapture(ended.id))handle.releasePointerCapture(ended.id);
  if(commit&&ended.value!==null){desired=ended.value;save();}
  paint();
 }
 function sync(nextShell,userId){
  const nextRail=nextShell.querySelector(':scope > .aps-sidebar');
  const nextKey=userId?KEY+userId:null;
  if(drag&&(shell!==nextShell||rail!==nextRail||key!==nextKey||
     !desktop.matches||nextShell.classList.contains('sidebar-user-collapsed')))end(false);
  const sameNodes=shell===nextShell&&rail===nextRail&&key===nextKey;
  shell=nextShell;rail=nextRail;
  if(key!==nextKey){key=nextKey;desired=key?read():null;}
  const attached=handle.parentElement===shell;
  if(!attached)shell.append(handle);
  const geometry=[win.innerWidth,desktop.matches,shell.classList.contains('sidebar-user-collapsed'),shell.dataset.sidebarWidthCustom||''].join('|');
  // Same signed shell/rail and viewport: the application content redraw cannot
  // change the fixed sidebar width. Avoid forcing layout of the new Board.
  if(sameNodes&&attached&&!drag&&lastGeometry===geometry)return;
  paint();
  lastGeometry=[win.innerWidth,desktop.matches,shell.classList.contains('sidebar-user-collapsed'),shell.dataset.sidebarWidthCustom||''].join('|');
 }
 handle.addEventListener('pointerdown',event=>{
  if(!active()||event.button!==0||drag)return;
  event.preventDefault();
  handle.focus({preventScroll:true});
  drag={id:event.pointerId,start:event.clientX,width:width(),value:null};
  handle.setPointerCapture(event.pointerId);
  shell.setAttribute('data-sidebar-resizing','');
 });
 handle.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  const delta=event.clientX-drag.start;
  if(drag.value===null&&Math.abs(delta)<2)return;
  drag.value=clamp(drag.width+delta);
  if(!frame)frame=win.requestAnimationFrame(()=>{frame=0;paint();});
 });
 handle.addEventListener('pointerup',event=>{if(drag?.id===event.pointerId)end(true);});
 for(const type of ['pointercancel','lostpointercapture']){
  handle.addEventListener(type,event=>{if(drag?.id===event.pointerId)end(false);});
 }
 handle.addEventListener('dblclick',()=>{
  if(!active())return;
  desired=null;save();paint();
 });
 handle.addEventListener('keydown',event=>{
  if(!active()||event.altKey||event.ctrlKey||event.metaKey)return;
  if(event.key==='Escape'&&drag){event.preventDefault();end(false);return;}
  const {min,max}=sidebarWidthBounds(shell.clientWidth),step=event.shiftKey?32:8;
  const next={ArrowLeft:width()-step,ArrowRight:width()+step,Home:min,End:max}[event.key];
  if(next===undefined)return;
  event.preventDefault();
  desired=clamp(next);save();paint();
 });
 return {sync};
}
