import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {allocateReplayPorts,validateReplayPorts,legacyInventoryPorts} from './disposable-replay-ports.mjs';
test('allocate distinct disposable ports without claiming an occupied port',async()=>{
 const occupied=createServer();
 await new Promise((resolve,reject)=>{occupied.once('error',reject);occupied.listen(0,'0.0.0.0',resolve);});
 try{
  const ports=await allocateReplayPorts();
  assert.equal(Object.keys(ports).length,9);
  assert.equal(new Set(Object.values(ports)).size,9);
  assert(!Object.values(ports).includes(occupied.address().port));
 }finally{await new Promise(resolve=>occupied.close(resolve));}
});
test('validate the exact dedicated port map and reject duplicate/out-of-range ports',()=>{
 assert.deepEqual(validateReplayPorts(legacyInventoryPorts),legacyInventoryPorts);
 assert.throws(()=>validateReplayPorts({...legacyInventoryPorts,db:legacyInventoryPorts.api}),/distinct/);
 assert.throws(()=>validateReplayPorts({...legacyInventoryPorts,db:0}),/Invalid/);
});
