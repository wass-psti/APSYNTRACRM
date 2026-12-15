import test from 'node:test';
import assert from 'node:assert/strict';
import {TRADELINK_REVISION_ZERO_FROM,tradeLinkDisplayRevision} from '../tradelink/revision-display.js';
import {serializeTradeLinkDocumentCsv,renderTradeLinkSavedWorkflowHistory} from '../tradelink-draft-workspace.js';

const createdAt=TRADELINK_REVISION_ZERO_FROM;
const before=new Date(Date.parse(createdAt)-1).toISOString();

test('first visible saved revision starts at 0 only under the new policy',()=>{
 assert.deepEqual([1,2,3].map(n=>tradeLinkDisplayRevision(n,before)),[1,2,3]);
 assert.deepEqual([1,2,3].map(n=>tradeLinkDisplayRevision(n,createdAt)),[0,1,2]);
 assert.equal(tradeLinkDisplayRevision(1,'invalid'),1);
 assert.equal(tradeLinkDisplayRevision(0,createdAt),0);
});

test('CSV exports the displayed revision while retaining the signed row identity',()=>{
 const row={documentNumber:'Q-ZERO-QA',documentType:'quotation',workflowState:'draft',
  archived:false,revision:1,createdAt,updatedAt:createdAt};
 assert.match(serializeTradeLinkDocumentCsv([row]),/"draft","0",/);
 assert.match(serializeTradeLinkDocumentCsv([{...row,createdAt:before}]),/"draft","1",/);
 assert.equal(row.revision,1);
});

test('history uses the original document creation time, never the event timestamp',()=>{
 const events=[{revision:1,at:createdAt,operation:'create',actorId:'fixture'}];
 assert.match(renderTradeLinkSavedWorkflowHistory(events,createdAt),/<td>0<\/td>/);
 assert.match(renderTradeLinkSavedWorkflowHistory(events,before),/<td>1<\/td>/);
});
