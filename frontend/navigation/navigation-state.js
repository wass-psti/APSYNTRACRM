// Presentation-only, ephemeral state. Never restore across a route or signed scope.
const regions = [
 '.sidebar-nav-scroll','.main-content','.board-group-scroll','.table-scroll',
 '.frt-ref-table-scroll','.frt-reference-detail-body','.frt-ic-table-scroll',
 '.tt-log-table-scroll','.tt-reports-table-scroll','.ttr-table-scroll',
 '.ft3-request-table-scroll','.oi-drawer','.oi-table-scroll',
 '.pl-drawer-scroll','.chatroom-message-timeline','.tl-records-scroll',
 '.tl-reference-editor-content','.teams-table-wrap','[data-navigation-scroll]'
].join(',');
const anchors='[data-item-id],[data-request-id],[data-record-id],[data-row-id],[data-group-id]';
function key(node){
 return node.id || node.getAttribute('data-navigation-scroll') ||
  node.querySelector('table[data-group-id]')?.dataset.groupId || '';
}
function anchor(container,top,bottom){
 for(const node of container.querySelectorAll(anchors)){
  const rect=node.getBoundingClientRect();
  if(rect.height>0&&rect.bottom>top&&rect.top<bottom){
   const attr=['data-item-id','data-request-id','data-record-id','data-row-id','data-group-id'].find(name=>node.hasAttribute(name));
   return {attr,value:node.getAttribute(attr),offset:rect.top-top};
  }
 }
 return null;
}
function resolveAnchor(container,saved){
 if(!saved)return null;
 return [...container.querySelectorAll('['+saved.attr+']')].find(node=>node.getAttribute(saved.attr)===saved.value);
}
function regionList(root){
 const result=[];
 for(const node of root.querySelectorAll(regions)){
  if(node.clientHeight===0||node.clientWidth===0)continue;
  const overflow=node.scrollHeight>node.clientHeight+1||node.scrollWidth>node.clientWidth+1;
  if(!overflow&&!node.scrollTop&&!node.scrollLeft)continue;
  result.push(node);
 }
 return result;
}
export function captureNavigation(root){
 const doc=root?.ownerDocument,win=doc?.defaultView;
 if(!win)return null;
 const entries=regionList(root).map(node=>{
  const rect=node.getBoundingClientRect();
  return {node,key:key(node),className:node.className,top:node.scrollTop,left:node.scrollLeft,
   anchor:node.scrollTop>0?anchor(node,rect.top,rect.bottom):null};
 });
 const active=doc.activeElement;
 const focus=root.contains(active)&&active.id?{node:active,id:active.id,start:active.selectionStart,end:active.selectionEnd}:null;
 return {entries,focus,route:win.location?.href,x:win.scrollX,y:win.scrollY,anchor:win.scrollY>0?anchor(root,0,win.innerHeight):null};
}
export function restoreNavigation(root,snapshot){
 const doc=root?.ownerDocument,win=doc?.defaultView;
 if(!win||!snapshot||!root.isConnected||snapshot.route!==win.location?.href)return;
 const available=regionList(root);
 for(const saved of snapshot.entries){
  let node=saved.node.isConnected&&root.contains(saved.node)?saved.node:null;
  if(!node){
   const matches=available.filter(candidate=>saved.key?key(candidate)===saved.key:candidate.className===saved.className);
   if(matches.length===1)node=matches[0];
  }
  if(!node)continue;
  const visible=resolveAnchor(node,saved.anchor);
  const top=visible?node.scrollTop+visible.getBoundingClientRect().top-node.getBoundingClientRect().top-saved.anchor.offset:saved.top;
  if(Math.abs(node.scrollTop-top)>1)node.scrollTop=top;
  if(Math.abs(node.scrollLeft-saved.left)>1)node.scrollLeft=saved.left;
 }
 const focus=snapshot.focus;
 // Restore only detached focus, never steal focus from another current control.
 if(focus&&!focus.node.isConnected&&doc.activeElement===doc.body){
  const target=doc.getElementById(focus.id);
  if(target&&root.contains(target)&&!target.disabled){
   target.focus({preventScroll:true});
   if(Number.isInteger(focus.start)&&typeof target.setSelectionRange==='function'){
    try{target.setSelectionRange(focus.start,focus.end);}catch{}
   }
  }
 }
 const visible=resolveAnchor(root,snapshot.anchor);
 const y=visible?win.scrollY+visible.getBoundingClientRect().top-snapshot.anchor.offset:snapshot.y;
 if(Math.abs(win.scrollY-y)>1||Math.abs(win.scrollX-snapshot.x)>1)win.scrollTo(snapshot.x,y);
}
export function preserveNavigation(root,commit){
 const snapshot=captureNavigation(root);
 const doc=root?.ownerDocument;
 let interacted=false;
 const markInteraction=event=>{if(event.isTrusted)interacted=true;};
 const events=['wheel','touchstart','pointerdown','keydown','focusin'];
 for(const type of events)doc?.addEventListener(type,markInteraction,true);
 try{return commit();}finally{
  for(const type of events)doc?.removeEventListener(type,markInteraction,true);
  if(!interacted)restoreNavigation(root,snapshot);
 }
}
