import module from './wasm-pkg/apsyntra_xlsx_pilot_bg.wasm';
import {initSync} from './wasm-pkg/apsyntra_xlsx_pilot.js';
import {extractBytes} from './bridge.mjs';
const instance={exports:initSync({module})};
// Local disposable harness only: browser directly uploads synthetic bytes.
const headers=()=>({'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type','access-control-expose-headers':'x-wasm-memory','x-wasm-memory':String(instance.exports.memory.buffer.byteLength)});
const max=8*1024*1024;
const tooLarge=()=>new Response(JSON.stringify({error:'Choose a nonempty file no larger than 8 MB.'}),{status:413,headers:headers()});
export default {
  async fetch(request) {
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:headers()});
    if(request.method==='GET')return new Response('disposable',{headers:headers()});
    if(request.method!=='POST')return new Response('POST only',{status:405,headers:headers()});
    if(Number(request.headers.get('content-length'))>max)return tooLarge();
    const input=new Uint8Array(await request.arrayBuffer());
    if(input.length>max)return tooLarge();
    const result=extractBytes(instance,input);
    return new Response(result,{headers:headers()});
  }
};
