// M6.3 experimental module Worker. This file is not imported by production.
import initWasm from './wasm-pkg/apsyntra_xlsx_pilot.js';
import {extractBytes} from './bridge.mjs';
import {resultParts,MAX_PART_BYTES} from './browser-worker-result.mjs';
import {splitWorksheetSections} from '../../frontend/board/import/import-parse.js';

const PROTOCOL=1,MAX_INPUT=8*1024*1024,MAX_MEMORY=128*1024*1024;
let instance=null,initializing=null,busy=false,stream=null;
const memoryBytes=()=>instance?.exports.memory.buffer.byteLength??0;
const send=(message,transfer=[])=>self.postMessage({protocol:PROTOCOL,...message},transfer);

async function initialize(){
  if(!initializing){
    initializing=initWasm({module_or_path:new URL('./wasm-pkg/apsyntra_xlsx_pilot_bg.wasm',import.meta.url)})
      .then(exports=>{instance={exports};return instance});
  }
  return initializing;
}

self.addEventListener('message',async event=>{
  const request=event.data;
  if(request?.protocol!==PROTOCOL||!Number.isSafeInteger(request.id)||request.id<1)return;
  const id=request.id;
  if(request.type==='init'){
    try{
      await initialize();
      send({type:'ready',id,memoryBytes:memoryBytes()});
    }catch{send({type:'fault',id,reason:'initialization-failed'})}
    return;
  }
  if(request.type==='next'){
    if(!stream||stream.id!==id)return;
    try{
      const next=stream.parts.next();
      if(next.done){
        send({type:'result-end',id,partCount:stream.count,memoryBytes:memoryBytes()});
        stream=null;busy=false;
      }else{
        const output=new TextEncoder().encode(JSON.stringify(next.value));
        if(output.byteLength>MAX_PART_BYTES)throw Error('Result part exceeds its transfer budget.');
        send({type:'result-part',id,index:stream.count++,buffer:output.buffer,memoryBytes:memoryBytes()},[output.buffer]);
      }
    }catch{stream=null;busy=false;send({type:'fault',id,reason:'result-stream-failed',memoryBytes:memoryBytes()})}
    return;
  }
  if(request.type!=='extract')return;
  if(busy){send({type:'fault',id,reason:'concurrent-request'});return}
  busy=true;
  try{
    if(!instance)throw Error('Worker was not initialized.');
    if(typeof request.name!=='string'||!request.name.toLowerCase().endsWith('.xlsx')||
       !(request.buffer instanceof ArrayBuffer)||request.buffer.byteLength===0||request.buffer.byteLength>MAX_INPUT){
      send({type:'validation-error',id,message:'Choose a nonempty file no larger than 8 MB.',memoryBytes:memoryBytes()});
      return;
    }
    send({type:'started',id,memoryBytes:memoryBytes()});
    const raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(extractBytes(instance,new Uint8Array(request.buffer))));
    const memory=memoryBytes();
    // This is a runtime fault, not a hidden memory reset or acceptance pass.
    if(memory>MAX_MEMORY){send({type:'fault',id,reason:'memory-limit',memoryBytes:memory});return}
    if(typeof raw.error==='string'){
      send({type:'validation-error',id,message:raw.error,memoryBytes:memory});
      return;
    }
    if(!Array.isArray(raw.sheets))throw Error('Invalid XLSX extraction receipt.');
    let sheets;
    if(request.rawRows===true)sheets=raw.sheets;
    else{
      // Reuse exact existing mapping/section semantics off the main thread.
      // The existing XML/CSV parser itself remains the main-thread fallback:
      // DOMParser is not available in a dedicated Worker.
      try{sheets=raw.sheets.flatMap(s=>splitWorksheetSections(s.entries,s.worksheet,s.formulaWarnings))}
      catch(error){
        if(error?.constructor!==Error)throw error;
        send({type:'validation-error',id,message:error.message,memoryBytes:memory});
        return;
      }
      if(!sheets.length){
        send({type:'validation-error',id,message:'Workbook contains no populated worksheets to import.',memoryBytes:memory});
        return;
      }
    }
    stream={id,parts:resultParts(sheets),count:0};
    send({type:'result-start',id,name:request.name,sheetCount:sheets.length,memoryBytes:memory});
  }catch{
    send({type:'fault',id,reason:'runtime-failed',memoryBytes:memoryBytes()});
  }finally{if(!stream)busy=false}
});
