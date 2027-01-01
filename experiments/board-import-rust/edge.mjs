import module from './wasm-pkg/apsyntra_xlsx_pilot_bg.wasm';
import {initSync} from './wasm-pkg/apsyntra_xlsx_pilot.js';
import {extract} from './bridge.mjs';
const instance={exports:initSync({module})};
export default {
  async fetch(request) {
    if(request.method==='GET')return new Response('disposable');
    if(request.method!=='POST')return new Response('POST only',{status:405});
    const input=new Uint8Array(await request.arrayBuffer());
    if(input.length>8*1024*1024)return new Response('too large',{status:413});
    const result=extract(instance,input);
    return new Response(result,{headers:{'content-type':'application/json','x-wasm-memory':String(instance.exports.memory.buffer.byteLength)}});
  }
};
