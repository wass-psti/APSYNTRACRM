/** Reorder temporary sort rules by their grip, without inserting an extra layout slot. */
export function installSortRuleDragging(root,{canDrag=()=>true,onReorder=()=>{}}={}){
 const doc=root.ownerDocument,win=doc.defaultView;
 let drag=null;
 const rows=host=>Array.from(host.children).filter(el=>el.matches('.mb76-sort-row-wrap'));
 const inside=(r,x,y)=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
 function finish(commit=false){
  const d=drag;if(!d)return;drag=null;
  d.row.classList.remove('mb85-sort-dragging');d.host.classList.remove('mb85-sort-reordering');
  if(root.hasPointerCapture(d.pointerId))root.releasePointerCapture(d.pointerId);
  if(!d.host.isConnected)return;
  if(!commit||!canDrag()){
   if(d.started)for(const row of d.original)d.host.append(row);
   return;
  }
  const reordered=rows(d.host);
  if(d.started&&reordered.some((row,i)=>row!==d.original[i]))onReorder(reordered.map(row=>row.dataset.mb76RowId));
 }
 root.addEventListener('pointerdown',event=>{
  const grip=event.target.closest?.('[data-mb76-drag-handle]');
  if(!grip||grip.disabled||event.button!==0||event.isPrimary===false||drag||!canDrag())return;
  const row=grip.closest('.mb76-sort-row-wrap'),host=row?.parentElement;
  if(!host?.matches('.mb71-sort-rows'))return;
  const original=rows(host);if(original.length<2)return;
  event.preventDefault();grip.focus({preventScroll:true});
  drag={row,host,original,pointerId:event.pointerId,x:event.clientX,y:event.clientY,started:false};
  try{root.setPointerCapture(event.pointerId);}catch{drag=null;}
 });
 root.addEventListener('pointermove',event=>{
  const d=drag;if(!d||event.pointerId!==d.pointerId)return;
  if(!d.host.isConnected||!canDrag()){finish();return;}
  if(!d.started){
   if(Math.hypot(event.clientX-d.x,event.clientY-d.y)<4)return;
   d.started=true;d.row.classList.add('mb85-sort-dragging');d.host.classList.add('mb85-sort-reordering');
  }
  event.preventDefault();
  // Read current row slots. The faded row itself occupies exactly one slot.
  // Do not move it in the gaps, in the header/footer, or outside the panel.
  const target=rows(d.host).find(row=>inside(row.getBoundingClientRect(),event.clientX,event.clientY));
  if(!target||target===d.row)return;
  const order=rows(d.host),from=order.indexOf(d.row),to=order.indexOf(target);
  if(to<from)target.before(d.row);else target.after(d.row);
 });
 root.addEventListener('pointerup',event=>{
  const d=drag;if(!d||event.pointerId!==d.pointerId)return;
  const commit=d.started&&d.host.isConnected&&inside(d.host.getBoundingClientRect(),event.clientX,event.clientY);
  finish(commit);
 });
 root.addEventListener('pointercancel',event=>{if(drag?.pointerId===event.pointerId)finish();});
 root.addEventListener('lostpointercapture',event=>{if(drag?.pointerId===event.pointerId)finish();});
 doc.addEventListener('keydown',event=>{if(drag&&event.key==='Escape'){event.preventDefault();finish();}},true);
 win?.addEventListener('blur',()=>finish());
 // Also cancel if the enclosing toolbar menu closes mid-gesture.
 root.addEventListener('toggle',event=>{if(drag&&event.target.matches?.('details')&&!event.target.open&&event.target.contains(drag.host))finish();},true);
}
