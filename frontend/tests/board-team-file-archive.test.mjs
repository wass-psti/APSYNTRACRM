import test from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {workspaceFileArchive,safeArchiveName,workspaceArchiveLimit} from '../board/collaboration/ui/board-item-file-archive.ts';
test('ZIP preserves all bytes including duplicates and prevents directory traversal',async()=>{
 const first=Uint8Array.of(0,1,2,255),second=new TextEncoder().encode('exact text');
 const archive=unzipSync(await workspaceFileArchive([{fileName:'../proof.txt',blob:new Blob([first])},{fileName:'_proof.txt',blob:new Blob([second])},{fileName:'empty',blob:new Blob([])}]));
 assert.deepEqual(Object.keys(archive),['_proof.txt','2-_proof.txt','empty']);assert.deepEqual(archive['_proof.txt'],first);assert.deepEqual(archive['2-_proof.txt'],second);assert.equal(archive.empty.length,0);
 assert.equal(safeArchiveName('__proto__'),'__proto__');assert.equal(safeArchiveName('...'),'attachment');
});
test('Oversized or empty archive does not read bytes',async()=>{
 await assert.rejects(workspaceFileArchive([]));await assert.rejects(workspaceFileArchive([{fileName:'huge',blob:{size:workspaceArchiveLimit+1,arrayBuffer:()=>{throw Error('unexpected read');}}}]));
});
