import {createServer} from 'node:net';
import assert from 'node:assert/strict';

const names=['db','shadow','api','studio','inbucket','pooler','analytics','vector','inspector'];
export const legacyInventoryPorts=Object.freeze({db:56432,shadow:56420,api:56431,studio:56433,inbucket:56434,pooler:56439,analytics:56437,vector:56438,inspector:56430});
export function validateReplayPorts(ports){
 assert(ports&&names.every(name=>Number.isInteger(ports[name])&&ports[name]>=1024&&ports[name]<=65535),'Invalid disposable replay ports');
 assert.equal(new Set(names.map(name=>ports[name])).size,names.length,'Disposable replay ports must be distinct');
 return Object.fromEntries(names.map(name=>[name,ports[name]]));
}
// Reserve all ports concurrently within this allocation so no two services
// receive the same port. Release immediately before the disposable stack starts.
export async function allocateReplayPorts(){
 const servers=[];const ports={};
 try{
  for(const name of names){
   const server=createServer();servers.push(server);
   await new Promise((resolve,reject)=>{server.once('error',reject);server.listen({host:'0.0.0.0',port:0,exclusive:true},resolve);});
   ports[name]=server.address().port;
  }
  return validateReplayPorts(ports);
 }finally{
  await Promise.all(servers.filter(server=>server.listening).map(server=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()))));
 }
}
