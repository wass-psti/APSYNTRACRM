// M6.3 experiment only. The existing parseImportFile is not modified or replaced.
import {parseImportFile} from '../../frontend/board/import/import-parse.js';
import {SheetResultAssembler,MAX_PART_BYTES} from './browser-worker-result.mjs';

const PROTOCOL=1,MAX_INPUT=8*1024*1024,MAX_MEMORY=128*1024*1024,DEFAULT_TIMEOUT=30_000;
const aborted=()=>new DOMException('Spreadsheet extraction was cancelled.','AbortError');
const createWorker=()=>new Worker(new URL('./browser-worker.mjs',import.meta.url),{type:'module'});
const isXlsx=file=>file&&typeof file.name==='string'&&file.name.toLowerCase().split('.').pop()==='xlsx'&&
  Number.isFinite(file.size)&&file.size>0&&file.size<=MAX_INPUT;

/**
 * Same successful value and validation error messages as parseImportFile.
 * Worker failure falls back once, using the original File (never its detached
 * transfer buffer). No queue: callers cancel the current import deliberately
 * before selecting a new file. Successful imports reuse the same Worker.
 */
export class SpreadsheetWorkerClient{
  constructor({workerFactory=createWorker,fallback=parseImportFile,timeoutMs=DEFAULT_TIMEOUT}={}){
    if(typeof workerFactory!=='function'||typeof fallback!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<1)
      throw Error('Invalid spreadsheet Worker configuration.');
    this.workerFactory=workerFactory;
    this.fallback=fallback;
    this.timeoutMs=timeoutMs;
    this.worker=null;
    this.handlers=null;
    this.ready=false;
    this.active=null;
    this.sequence=0;
    this.generation=0;
    this.disposed=false;
    this.lastReceipt=null; // Local diagnostics only; not part of import output.
  }

  parse(file,{includeRowNumbers=false,rawRows=false}={}, {signal}={}){
    if(this.disposed)return Promise.reject(Error('Spreadsheet Worker has been disposed.'));
    if(this.active)return Promise.reject(Error('A spreadsheet import is already in progress.'));
    if(signal?.aborted)return Promise.reject(aborted());
    return new Promise((resolve,reject)=>{
      const request={
        id:++this.sequence,file,options:{includeRowNumbers,rawRows},signal,
        resolve,reject,phase:'starting',timer:null,nextTimer:null,settled:false,started:performance.now(),
        generation:this.generation,memoryBytes:0,partCount:0,maxPartMs:0,maxPartBytes:0,totalPartMs:0,finishMs:0,
      };
      this.active=request;
      request.abort=()=>this.cancel();
      signal?.addEventListener('abort',request.abort,{once:true});
      if(!isXlsx(file)){this.useFallback(request,'unsupported-file');return}
      request.timer=setTimeout(()=>this.failWorker(request,'timeout'),this.timeoutMs);
      try{
        if(!this.worker)this.openWorker();
        request.generation=this.generation;
        if(this.ready)this.sendFile(request);
        else{
          request.phase='initializing';
          this.worker.postMessage({protocol:PROTOCOL,type:'init',id:request.id});
        }
      }catch{this.failWorker(request,'initialization-failed')}
    });
  }

  openWorker(){
    const worker=this.workerFactory();
    if(!worker||typeof worker.postMessage!=='function'||typeof worker.addEventListener!=='function'||typeof worker.terminate!=='function')
      throw Error('Dedicated Workers are unavailable.');
    this.worker=worker;
    this.ready=false;
    this.generation++;
    const message=event=>{if(this.worker===worker)this.receive(event.data)};
    const error=event=>{
      if(this.worker!==worker)return;
      event.preventDefault?.();
      if(this.active)this.failWorker(this.active,'worker-error');
      else this.closeWorker();
    };
    this.handlers={message,error,messageerror:error};
    for(const [type,handler] of Object.entries(this.handlers))worker.addEventListener(type,handler);
  }

  closeWorker(){
    const worker=this.worker;
    if(!worker)return;
    // Discard identity before terminate: queued old messages are stale.
    this.worker=null;
    this.ready=false;
    for(const [type,handler] of Object.entries(this.handlers??{}))worker.removeEventListener(type,handler);
    this.handlers=null;
    worker.terminate();
  }

  current(request){return this.active===request&&!request.settled}

  receive(message){
    const request=this.active;
    // Delayed or duplicate replies from an old request never reach the UI.
    if(!request||!this.current(request)||message?.id!==request.id||request.generation!==this.generation)return;
    if(message.protocol!==PROTOCOL){this.failWorker(request,'protocol-error');return}
    if(Number.isSafeInteger(message.memoryBytes)&&message.memoryBytes>=0)request.memoryBytes=message.memoryBytes;
    if(message.type==='fault'){this.failWorker(request,message.reason||'runtime-failed');return}
    if(request.memoryBytes>MAX_MEMORY){this.failWorker(request,'memory-limit');return}
    if(message.type==='ready'){
      if(request.phase==='initializing'){
        this.ready=true;
        this.sendFile(request);
      }
      return; // Ignore duplicate initialization receipts.
    }
    if(request.phase==='extracting'){
      if(message.type==='started')return; // Actual extraction off-thread.
      if(message.type==='validation-error'&&typeof message.message==='string'){
        this.complete(request,null,Error(message.message),'wasm-worker','validation-error');return;
      }
      if(message.type!=='result-start'||message.name!==request.file.name){
        this.failWorker(request,'protocol-error');return;
      }
      try{request.assembler=new SheetResultAssembler(message.name,message.sheetCount,Boolean(request.options.rawRows))}
      catch{this.failWorker(request,'protocol-error');return}
      request.phase='receiving';
      this.nextPart(request);return;
    }
    if(request.phase!=='receiving')return;
    if(message.type==='result-end'){
      let result;
      try{const start=performance.now();result=request.assembler.finish(message.partCount);request.finishMs=performance.now()-start}
      catch{this.failWorker(request,'protocol-error');return}
      this.complete(request,result,null,'wasm-worker','success');return;
    }
    if(message.type!=='result-part'||message.index!==request.assembler.count||
       !(message.buffer instanceof ArrayBuffer)||!message.buffer.byteLength||message.buffer.byteLength>MAX_PART_BYTES){
      this.failWorker(request,'protocol-error');return;
    }
    try{
      const start=performance.now();
      request.assembler.append(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(message.buffer)));
      const elapsed=performance.now()-start;
      request.partCount++;request.totalPartMs+=elapsed;request.maxPartMs=Math.max(request.maxPartMs,elapsed);
      request.maxPartBytes=Math.max(request.maxPartBytes,message.buffer.byteLength);
    }
    catch{this.failWorker(request,'protocol-error');return}
    this.nextPart(request);
  }

  nextPart(request){
    // Pull exactly one bounded chunk at a time. Yield to trusted input and
    // rendering before requesting the next; never queue the whole workbook
    // back onto the main thread as one giant JSON/structured clone task.
    request.nextTimer=setTimeout(()=>{
      request.nextTimer=null;
      if(!this.current(request)||request.phase!=='receiving')return;
      try{this.worker.postMessage({protocol:PROTOCOL,type:'next',id:request.id})}
      catch{this.failWorker(request,'transfer-failed')}
    },0);
  }

  async sendFile(request){
    if(!this.current(request))return;
    request.phase='reading';
    let buffer;
    try{buffer=await request.file.arrayBuffer()}
    catch(error){if(this.current(request))this.complete(request,null,error,'wasm-worker','file-read-error');return}
    if(!this.current(request))return;
    if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==request.file.size){
      this.failWorker(request,'invalid-file-buffer');return;
    }
    request.phase='extracting';
    try{
      this.worker.postMessage({protocol:PROTOCOL,type:'extract',id:request.id,
        name:request.file.name,rawRows:Boolean(request.options.rawRows),buffer},[buffer]);
    }catch{this.failWorker(request,'transfer-failed')}
  }

  failWorker(request,reason){
    if(!this.current(request)||request.phase==='fallback')return;
    // WASM extraction is synchronous inside its Worker. Termination, not a
    // queued cancellation message, stops computation before JS fallback.
    this.closeWorker();
    this.useFallback(request,reason);
  }

  async useFallback(request,reason){
    if(!this.current(request)||request.phase==='fallback')return;
    clearTimeout(request.timer);
    clearTimeout(request.nextTimer);request.nextTimer=null;request.assembler=null;
    request.timer=null;
    request.phase='fallback';
    try{
      const result=await this.fallback(request.file,request.options);
      if(this.current(request))this.complete(request,result,null,'javascript-fallback',reason);
    }catch(error){
      if(this.current(request))this.complete(request,null,error,'javascript-fallback',reason);
    }finally{
      // The existing JS engine cannot be interrupted mid-call. If cancelled,
      // hold the import slot until its promise settles to avoid overlap.
      if(this.active===request&&request.settled)this.active=null;
    }
  }

  complete(request,result,error,mode,reason){
    if(!this.current(request))return;
    request.settled=true;
    clearTimeout(request.timer);
    clearTimeout(request.nextTimer);request.nextTimer=null;request.assembler=null;
    request.signal?.removeEventListener('abort',request.abort);
    this.active=null;
    this.lastReceipt={id:request.id,generation:request.generation,mode,reason,
      success:!error,memoryBytes:request.memoryBytes,elapsedMs:performance.now()-request.started,
      partCount:request.partCount,maxPartMs:request.maxPartMs,maxPartBytes:request.maxPartBytes,totalPartMs:request.totalPartMs,finishMs:request.finishMs};
    if(error)request.reject(error);
    else request.resolve(result);
  }

  cancel(){
    const request=this.active;
    if(!request||request.settled)return false;
    request.settled=true;
    clearTimeout(request.timer);
    clearTimeout(request.nextTimer);request.nextTimer=null;request.assembler=null;
    request.signal?.removeEventListener('abort',request.abort);
    if(request.phase!=='fallback'){
      this.closeWorker();
      this.active=null;
    }
    this.lastReceipt={id:request.id,generation:request.generation,mode:'cancelled',reason:'cancelled',
      success:false,memoryBytes:request.memoryBytes,elapsedMs:performance.now()-request.started};
    request.reject(aborted()); // Cancellation never invokes fallback.
    return true;
  }

  dispose(){
    if(this.disposed)return;
    this.disposed=true;
    this.cancel();
    this.closeWorker();
  }
}
