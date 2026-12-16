/** A scoped, foreground-only read loop. Never writes financial records. */
export function createLinkedExpenseRefresh({read,apply,isCurrent,isVisible,
 schedule=(fn,delay)=>setTimeout(fn,delay),cancel=id=>clearTimeout(id),interval=30000}){
 let generation=0, timer=null, running=false, active=false;
 const stopTimer=()=>{if(timer!==null)cancel(timer);timer=null;};
 const arm=()=>{
  stopTimer();
  if(active&&isCurrent()&&isVisible())timer=schedule(()=>{timer=null;void refresh();},interval);
 };
 async function refresh(){
  stopTimer();
  if(!active||!isCurrent()||!isVisible()||running)return;
  const ticket=generation;
  running=true;
  try{
   const summary=await read();
   if(active&&ticket===generation&&isCurrent()&&isVisible())apply({summary});
  }catch{
   if(active&&ticket===generation&&isCurrent()&&isVisible())apply({error:true});
  }finally{
   if(ticket===generation){running=false;arm();}
  }
 }
 return Object.freeze({
  start(){active=true;arm();},
  wake(){if(!isVisible()){stopTimer();return;}void refresh();},
  stop(){active=false;++generation;running=false;stopTimer();}
 });
}
