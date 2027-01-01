import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SpreadsheetWorkerClient} from './browser-worker-client.mjs';
import {resultParts,SheetResultAssembler,MAX_PART_BYTES} from './browser-worker-result.mjs';

const workbook=()=>new File([new Uint8Array([1,2,3])],'review.xlsx');
class FakeWorker extends EventTarget{
  constructor(mode='success'){
    super();this.mode=mode;this.messages=[];this.terminated=false;this.completed=0;
  }
  postMessage(message,transfer=[]){
    const clone=structuredClone(message,{transfer});this.messages.push(clone);
    if(message.type==='init'){
      if(this.mode==='init-failure')queueMicrotask(()=>this.reply({id:clone.id,type:'fault',reason:'initialization-failed'}));
      else if(this.mode!=='init-hang')queueMicrotask(()=>{
        this.reply({id:clone.id,type:'ready',memoryBytes:65536});
        if(this.mode==='duplicate-ready')this.reply({id:clone.id,type:'ready',memoryBytes:65536});
      });
    }else if(message.type==='next'){
      const next=this.parts.next();
      queueMicrotask(()=>{
        if(next.done)this.reply({id:clone.id,type:'result-end',partCount:this.partCount,memoryBytes:65536});
        else this.reply({id:clone.id,type:'result-part',index:this.partCount++,memoryBytes:65536,
          buffer:new TextEncoder().encode(JSON.stringify(next.value)).buffer});
      });
    }else if(this.mode==='success'||this.mode==='duplicate-ready'){
      this.completed++;
      const name='Sheet1',value=String(this.completed);
      const sheet=clone.rawRows?{name,worksheet:name,entries:[{number:1,values:[value]}],formulaWarnings:[]}:
        {name,worksheet:name,headerRow:1,headers:['Item'],rows:[[value]],rowNumbers:[2],omittedRows:[],structuralWarnings:[],formulaWarnings:[]};
      this.parts=resultParts([sheet]);this.partCount=0;
      queueMicrotask(()=>this.reply({id:clone.id,type:'result-start',name:clone.name,sheetCount:1,memoryBytes:65536}));
    }else if(this.mode==='validation-error')queueMicrotask(()=>this.reply({id:clone.id,type:'validation-error',message:'Workbook contains invalid XML.',memoryBytes:1024}));
    else if(this.mode==='runtime-failure')queueMicrotask(()=>this.reply({id:clone.id,type:'fault',reason:'runtime-failed',memoryBytes:1024}));
    else if(this.mode==='memory-failure')queueMicrotask(()=>this.reply({id:clone.id,type:'fault',reason:'memory-limit',memoryBytes:128*1024*1024+65536}));
  }
  reply(message){this.dispatchEvent(new MessageEvent('message',{data:{protocol:1,...message}}))}
  terminate(){this.terminated=true}
}
function fixture(modes=['success'],timeoutMs=1000){
  const workers=[],calls=[];
  const client=new SpreadsheetWorkerClient({timeoutMs,workerFactory:()=>{
    const worker=new FakeWorker(modes[workers.length]??'success');workers.push(worker);return worker;
  },fallback:async(file,options)=>{
    calls.push({file,options,bytes:[...new Uint8Array(await file.arrayBuffer())]});
    return {name:file.name,type:'xlsx',sheets:[{rows:[['JS']]}]};
  }});
  return {client,workers,calls};
}
const waitFor=async check=>{for(let i=0;i<100;i++){if(check())return;await new Promise(r=>setTimeout(r,2))}assert.fail('Condition not reached')};

test('lazy init, input transferable and persistent Worker; rawRows contract unchanged',async()=>{
  const f=fixture(['duplicate-ready']),file=workbook();
  const one=await f.client.parse(file,{rawRows:true,includeRowNumbers:true});
  const two=await f.client.parse(file);
  assert.equal(one.sheets[0].entries[0].values[0],'1');assert.equal(two.sheets[0].rows[0][0],'2');
  assert.equal(f.workers.length,1);assert.equal(f.workers[0].messages.filter(m=>m.type==='init').length,1);
  assert.equal(f.workers[0].messages.filter(m=>m.type==='extract').length,2);
  const requests=f.workers[0].messages.filter(m=>m.type==='extract');assert.equal(requests[0].rawRows,true);assert.equal(requests[1].rawRows,false);
  assert.deepEqual([...new Uint8Array(requests[0].buffer)],[1,2,3]);
  assert.equal(f.calls.length,0);assert.equal(f.client.lastReceipt.generation,1);
  f.client.dispose();assert.equal(f.workers[0].terminated,true);
});
test('workbook validation error returns unchanged and does not fallback',async()=>{
  const f=fixture(['validation-error']);
  await assert.rejects(f.client.parse(workbook()),{message:'Workbook contains invalid XML.'});
  assert.equal(f.calls.length,0);assert.equal(f.client.lastReceipt.reason,'validation-error');assert.equal(f.workers[0].terminated,false);
  f.client.dispose();
});
for(const mode of ['init-failure','runtime-failure','memory-failure','init-hang','hang']){
  test(mode+' falls back exactly once with original File, terminates, and next import recreates',async()=>{
    const f=fixture([mode,'success'],mode.includes('hang')?30:1000),file=workbook();
    const result=await f.client.parse(file,{rawRows:true,includeRowNumbers:true});
    assert.equal(result.sheets[0].rows[0][0],'JS');
    assert.equal(f.calls.length,1);assert.equal(f.calls[0].file,file);assert.deepEqual(f.calls[0].bytes,[1,2,3]);
    assert.deepEqual(f.calls[0].options,{rawRows:true,includeRowNumbers:true});assert.equal(f.workers[0].terminated,true);
    const reason=mode.includes('hang')?'timeout':mode==='init-failure'?'initialization-failed':mode==='memory-failure'?'memory-limit':'runtime-failed';
    assert.equal(f.client.lastReceipt.reason,reason);
    if(mode==='memory-failure')assert.ok(f.client.lastReceipt.memoryBytes>128*1024*1024);
    await f.client.parse(file);assert.equal(f.workers.length,2);assert.equal(f.calls.length,1);assert.equal(f.client.lastReceipt.generation,2);
    f.client.dispose();
  });
}
test('cancel after transfer terminates worker, no JS fallback, stale replies ignored and next request safe',async()=>{
  const f=fixture(['hang','success']),controller=new AbortController(),file=workbook();
  const first=f.client.parse(file,{}, {signal:controller.signal});
  await waitFor(()=>f.workers[0]?.messages.some(m=>m.type==='extract'));
  await assert.rejects(f.client.parse(file),/already in progress/);
  const firstId=f.workers[0].messages.at(-1).id;
  controller.abort();await assert.rejects(first,{name:'AbortError'});
  assert.equal(f.workers[0].terminated,true);assert.equal(f.calls.length,0);
  const next=f.client.parse(file);
  // Old Worker cannot fulfill the newer promise, even with its id.
  f.workers[0].reply({id:firstId+1,type:'validation-error',message:'stale'});
  assert.equal((await next).sheets[0].rows[0][0],'1');
  assert.equal(f.calls.length,0);assert.equal(f.client.lastReceipt.generation,2);f.client.dispose();
});
test('pre-aborted and unsupported CSV/no-size inputs preserve fallback behavior without creating a Worker',async()=>{
  const f=fixture(),signal=AbortSignal.abort();
  await assert.rejects(f.client.parse(workbook(),{}, {signal}),{name:'AbortError'});
  assert.equal(f.workers.length,0);assert.equal(f.calls.length,0);
  const csv=new File(['item,value\nA,1'],'review.csv');
  await f.client.parse(csv,{includeRowNumbers:true});assert.equal(f.workers.length,0);assert.equal(f.calls.length,1);
  f.client.dispose();await assert.rejects(f.client.parse(workbook()),/disposed/);
});
test('cancelled legacy JS fallback holds single operation slot until uninterruptible promise settles',async()=>{
  let release,started=false;
  const f=new SpreadsheetWorkerClient({workerFactory:()=>{throw Error('unavailable')},fallback:()=>{started=true;return new Promise(r=>{release=r})}});
  const pending=f.parse(workbook());await waitFor(()=>started);
  assert.equal(f.cancel(),true);await assert.rejects(pending,{name:'AbortError'});
  await assert.rejects(f.parse(workbook()),/already in progress/);
  release({name:'review.xlsx',type:'xlsx',sheets:[]});await waitFor(()=>!f.active);f.dispose();
});

test('bounded result streaming reconstructs maximum cell and large row exactly, rejects partial/reordered/duplicate parts',()=>{
 const long='💡'.repeat(65536),row=Array.from({length:256},(_,i)=>i===7?long:i%3===0?null:'x'.repeat(1000));
 const sheet={name:'Dense',worksheet:'Dense',entries:[{number:10,values:row},{number:11,values:['end']}],formulaWarnings:[{row:11,cell:'A11',column:'Column'}]};
 const assembler=new SheetResultAssembler('dense.xlsx',1,true),parts=[...resultParts([sheet])];
 assert.ok(parts.some(p=>p.kind==='row'));assert.ok(parts.some(p=>p.kind==='cells'));
 for(const part of parts){
   const bytes=new TextEncoder().encode(JSON.stringify(part));assert.ok(bytes.byteLength<=MAX_PART_BYTES);
   assembler.append(JSON.parse(new TextDecoder().decode(bytes)));
 }
 assert.deepEqual(assembler.finish(parts.length),{name:'dense.xlsx',type:'xlsx',sheets:[sheet]});
 const incomplete=new SheetResultAssembler('dense.xlsx',1,true);incomplete.append(parts[0]);
 assert.throws(()=>incomplete.finish(1),/Incomplete/);assert.throws(()=>incomplete.append(parts[0]),/Invalid/);
});
