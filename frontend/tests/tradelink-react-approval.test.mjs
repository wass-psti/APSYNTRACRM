import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {TradeLinkRevisionHistory} from '../apps/TradeLink/ui/TradeLinkRevisionHistory.js';

const documentId='17fb2227-a0b0-4ff0-9e58-105640d719a7';
const revisions=[
 {
  revision:5,
  workflowState:'approved',
  approved:true,
  current:true,
  snapshotSource:'captured',
  revisionAt:'2026-12-09T16:00:00.000Z',
  primaryAt:'2026-12-09T15:30:00.000Z',
  secondaryAt:'2026-12-09T16:00:00.000Z'
 },
 {
  revision:4,
  workflowState:'revision-required',
  approved:false,
  current:false,
  snapshotSource:'baseline',
  revisionAt:'2026-12-08T04:00:00.000Z',
  primaryAt:null,
  secondaryAt:null
 }
];

test('TradeLink React history renders approval state, review times and signed revision actions',()=>{
 const html=renderToStaticMarkup(createElement(TradeLinkRevisionHistory,{
  documentId,selectedRevision:5,revisions,canManage:true,busy:false
 }));
 assert.match(html,/Revision history/);
 assert.match(html,/Approved/);
 assert.match(html,/Primary review/);
 assert.match(html,/Secondary review/);
 assert.match(html,/Philippine Standard Time \(Asia\/Manila, UTC\+08:00\)/);
 assert.match(html,/data-action="tradelink-document-revision-open"/);
 assert.match(html,/data-action="tradelink-document-revision-print"/);
 assert.match(html,/Current/);
 assert.match(html,/Earlier revisions were not retained/);
 assert.match(html,/Dec 10, 2026/);
});

test('TradeLink React history keeps printing unavailable to ordinary viewers',()=>{
 const html=renderToStaticMarkup(createElement(TradeLinkRevisionHistory,{
  documentId,selectedRevision:5,revisions,canManage:false,busy:false
 }));
 assert.match(html,/data-action="tradelink-document-revision-open"/);
 assert.doesNotMatch(html,/tradelink-document-revision-print/);
});

test('TradeLink React history disables mutation-adjacent actions while a revision is loading',()=>{
 const html=renderToStaticMarkup(createElement(TradeLinkRevisionHistory,{
  documentId,selectedRevision:4,revisions,canManage:true,busy:true
 }));
 assert.match(html,/disabled=""/);
});
