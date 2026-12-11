import test from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {zipFRTAttachmentFiles} from '../apps/FundTracker/ui/attachment-zip.js';
test('bulk archive retains duplicate names safely and original bytes',()=>{
 const files=[{name:'receipt.pdf',bytes:new Uint8Array([1,2,3]).buffer},
  {name:'receipt.pdf',bytes:new Uint8Array([4,5,6]).buffer},{name:'../a.txt',bytes:new Uint8Array([7]).buffer}];
 const unzipped=unzipSync(zipFRTAttachmentFiles(files));
 assert.deepEqual(Object.keys(unzipped),['receipt.pdf','2-receipt.pdf','_a.txt']);
 assert.deepEqual([...unzipped['receipt.pdf']],[1,2,3]);assert.deepEqual([...unzipped['2-receipt.pdf']],[4,5,6]);
});
