/** Browser-monotonic native scroll observation; no app or transport modification. */
export function observeVisibleScroll({offset,groupId,expectedId,timeout=20000}){
 return new Promise((resolve,reject)=>{
  const selector='table[data-group-id="'+CSS.escape(groupId)+'"] tbody';
  let timeoutId,frameId,startFrame,begin,targetY,initialY,maxY,previousFrame,dispatchEnd,first=null,settledEvent=null,done=false;
  const events=[],frames=[];let observerWorkMs=0,maxObserverWorkMs=0;
  const end=(error,result)=>{
   if(done)return;done=true;clearTimeout(timeoutId);cancelAnimationFrame(frameId);window.removeEventListener('scroll',onScroll,true);error?reject(error):resolve(result);
  };
  const onScroll=e=>{
   if(begin===undefined||!(e.target===document||e.target===window))return;
   const mark={eventStamp:e.timeStamp,receive:performance.now(),trusted:e.isTrusted,y:window.scrollY};
   events.push(mark);if(events.length>1500){end(new Error('scroll event bound exceeded'));return;}
   if(mark.trusted&&mark.eventStamp>=begin&&Math.abs(mark.y-targetY)<=1)settledEvent=mark;
  };
  timeoutId=setTimeout(()=>end(new Error('exact visible destination timed out '+JSON.stringify({offset,expectedId,initialY,maxY,targetY,begin,dispatchEnd,events:events.slice(0,8),firstFrames:frames.slice(0,4),lastFrames:frames.slice(-4),frameCount:frames.length,visibility:document.visibilityState,hasFocus:document.hasFocus()}))),timeout);
  window.addEventListener('scroll',onScroll,{capture:true,passive:true});
  frameId=requestAnimationFrame(stamp=>{
   try{
    const body=document.querySelector(selector),row=body?.querySelector('tr[aria-rowindex]');if(!body||!row)throw Error('missing native scroll surface');
    initialY=window.scrollY;maxY=document.documentElement.scrollHeight-innerHeight;
    const top=body.getBoundingClientRect().top+initialY,physicalRowHeight=row.getBoundingClientRect().height;
    const table=body.closest('table'),virtual=table.hasAttribute('data-board-virtual');
    let logicalCount=null,start=null,windowEnd=null,aboveHeight=null,belowHeight=null,abovePitch=null,belowPitch=null,pitch=physicalRowHeight;
    if(virtual){
     const mounted=body.querySelectorAll('tr[aria-rowindex]');
     logicalCount=Number(table.getAttribute('aria-rowcount'))-1;
     start=Number(mounted[0].getAttribute('aria-rowindex'))-2;
     windowEnd=Number(mounted[mounted.length-1].getAttribute('aria-rowindex'))-1;
     if(![logicalCount,start,windowEnd].every(Number.isSafeInteger)||start<0||windowEnd<=start||windowEnd>logicalCount||windowEnd-start!==mounted.length)throw Error('invalid virtual logical window');
     if(start>0){if(!body.firstElementChild.matches('.board-virtual-spacer[height]'))throw Error('missing above spacer');aboveHeight=Number(body.firstElementChild.getAttribute('height'));abovePitch=aboveHeight/start;}
     if(windowEnd<logicalCount){if(!body.lastElementChild.matches('.board-virtual-spacer[height]'))throw Error('missing below spacer');belowHeight=Number(body.lastElementChild.getAttribute('height'));belowPitch=belowHeight/(logicalCount-windowEnd);}
     pitch=abovePitch??belowPitch;
     if(![36,44,72,108].includes(pitch)||(abovePitch!==null&&belowPitch!==null&&abovePitch!==belowPitch))throw Error('invalid logical pitch');
    }
    if(!Number.isFinite(physicalRowHeight)||physicalRowHeight<=0||!Number.isFinite(pitch)||pitch<=0)throw Error('invalid row geometry');
    const placement={virtual,top,physicalRowHeight,pitch,logicalCount,start,end:windowEnd,aboveHeight,belowHeight,abovePitch,belowPitch};
    const requested=offset===0?0:top+offset*pitch;
    targetY=Math.max(0,Math.min(maxY,requested));const noMotion=Math.abs(initialY-targetY)<=1;
    startFrame=stamp;previousFrame=stamp;begin=performance.now();window.scrollTo(0,requested);dispatchEnd=performance.now();
    const check=raf=>{
     try{
      const probeBegin=performance.now(),actualY=window.scrollY,target=document.querySelector(selector+' tr[aria-rowindex="'+(offset+2)+'"]');
      const rect=target?.getBoundingClientRect(),actualMax=document.documentElement.scrollHeight-innerHeight,viewport=[innerWidth,innerHeight];
      // Existing mounted row is not sufficient; actual selected destination must intersect
      // viewport and reached offset must match native requested/clamped position.
      const visible=!!rect&&rect.bottom>0&&rect.top<viewport[1]&&rect.right>0&&rect.left<viewport[0]&&rect.height>0&&rect.width>0;
      const destination=!!target&&target.isConnected&&target.dataset.bulkRow===expectedId&&visible&&Math.abs(actualY-targetY)<=1;
      const eventReady=noMotion||!!settledEvent;
      const measuredAt=performance.now(),probeWorkMs=measuredAt-probeBegin;
      const recordStart=performance.now();
      const sample={raf,receive:probeBegin,measuredAt,interval:raf-previousFrame,y:actualY,maxScrollY:actualMax,id:target?.dataset.bulkRow??null,visible,actualRect:rect?{top:rect.top,bottom:rect.bottom,left:rect.left,right:rect.right,width:rect.width,height:rect.height}:null,viewport,destination,eventReady,probeWorkMs};
      frames.push(sample);previousFrame=raf;
      if(destination&&eventReady){
       if(first){
        const endAt=measuredAt,charge=performance.now()-recordStart;observerWorkMs+=charge;maxObserverWorkMs=Math.max(maxObserverWorkMs,charge);
        // The first exact RAF's output has had a native frame opportunity before this second exact RAF.
        end(null,{offset,expectedId,requested,targetY,initialY,initialMax:maxY,placement,noMotion,startFrame,begin,dispatchEnd,events,frames,first,second:sample,endAt,elapsed:endAt-begin,observerWorkMs,maxObserverWorkMs,geometry:{offset,id:sample.id,scrollY:sample.y,maxScrollY:sample.maxScrollY},legacy:'not measured: separate driver calls would alter observed workload'});
        return;
       }
       first=sample;
      }else first=null;
      const charge=performance.now()-recordStart;observerWorkMs+=charge;maxObserverWorkMs=Math.max(maxObserverWorkMs,charge);
      if(frames.length>1500){end(new Error('scroll frame bound exceeded'));return;}
      frameId=requestAnimationFrame(check);
     }catch(e){end(e);}
    };
    frameId=requestAnimationFrame(check);
   }catch(e){end(e);}
  });
 });
}
