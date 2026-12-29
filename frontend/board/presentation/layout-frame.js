/** Batch finite Board geometry reads before any dependent presentation writes.
 * A disconnected view can cancel its own work; no polling or record state. */
const batches=new WeakMap();
export function scheduleBoardGeometry(win,key,measure){
 if(!win||typeof win.requestAnimationFrame!=='function')return ()=>{};
 let batch=batches.get(win);
 if(!batch){
  batch={frame:0,pending:new Map()};
  batches.set(win,batch);
 }
 const job={measure};
 batch.pending.set(key,job);
 if(!batch.frame)batch.frame=win.requestAnimationFrame(()=>{
  batch.frame=0;
  const jobs=[...batch.pending.values()];
  batch.pending.clear();
  const writes=jobs.map(job=>job.measure()).filter(write=>typeof write==='function');
  for(const write of writes)write();
 });
 return ()=>{
  if(batch.pending.get(key)!==job)return;
  batch.pending.delete(key);
  if(!batch.pending.size&&batch.frame){
   win.cancelAnimationFrame(batch.frame);batch.frame=0;
  }
 };
}
