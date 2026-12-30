import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
test('TradeLink approval-free release uses consistent browser asset identities',()=>{
 const tag='cp-tl-account-approval-01-20261202-01';
 const creator='cp-tl-creator-attribution-01-20261127-01';
 const selection='cp-tl-account-approval-01-20261202-01';
 const repository='cp-tl-opt-01-20261127-01';
 const approval='cp-tl-universal-edit-01k-20261126-01-cp-tl-approval-02-20261127';
 const snapshotRelease='cp-tl-account-approval-01-20261202-01';
 const longRelease='cp-crm-dropdown-02a2-20261205-cp-tl-shared-visibility-02-20261210-cp-tl-use-time-02a-20261210-cp-tl-use-time-ui-01-20261210-cp-tl-use-time-03a-20261210-cp-tl-react-02a-20261210-cp-signed-context-01a-cp-tl-repeat-document-01a-cp-tl-print-shared-01a-20261216-cp-tl-row-actions-02-cp-tl-monday-form-parity-01-cp-tl-party-picker-01-cp-tl-payment-banks-01-cp-tl-quote-layout-01-cp-tl-rich-desc-01';
 // CP-TL-RICH-DESC-ALL-01: the shared item description editor reaches browsers
 // only when the importers of its module carry a new address.
 const descriptionRelease='-cp-tl-rich-desc-all-01-20261223';
 const refreshRelease='-cp-global-refresh-02b-cp-global-refresh-02c';
 const imports=[
  ['index.html','./frontend/app.js'],
  ['frontend/app.js','./tradelink-ui.js',selection+'-'+longRelease+refreshRelease],
  ['frontend/app.js','./tradelink-draft-workspace.js',snapshotRelease+'-'+longRelease+descriptionRelease+refreshRelease+'-cp-tl-optional-tin'],
  ['frontend/app.js','./tradelink-native.js',snapshotRelease+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a-cp-tl-payment-banks-01'],
  ['frontend/app.js','./tradelink-saved-document-output.js',snapshotRelease+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a-cp-tl-payment-banks-01-cp-tl-rich-desc-01'],
  ['frontend/tradelink-ui.js','./tradelink-application.js',selection+'-'+longRelease+refreshRelease],
  ['frontend/tradelink-application.js','./tradelink-draft-workspace.js',selection+'-'+longRelease+descriptionRelease+refreshRelease+'-cp-tl-optional-tin'],
  ['frontend/tradelink-application.js','./tradelink-domain-client.js',tag+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a-cp-tl-payment-banks-01'],
  ['frontend/tradelink-draft-workspace.js','./tradelink-native.js',snapshotRelease+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a-cp-tl-payment-banks-01'],
  ['frontend/tradelink-draft-workspace.js','./tradelink/approval-policy.js'],
  ['frontend/tradelink-native.js','./tradelink-domain-client.js',snapshotRelease+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a-cp-tl-payment-banks-01'],
  ['frontend/tradelink-domain-client.js','./tradelink/approval-policy.js'],
  ['frontend/tradelink-saved-document-output.js','./tradelink-domain-client.js',snapshotRelease+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a-cp-tl-payment-banks-01'],
  ['frontend/tradelink-saved-document-output.js','./tradelink/approval-policy.js'],
  ['frontend/tradelink-saved-document-output.js','./tradelink/quotation-print.js',snapshotRelease+'-cp-tl-rich-desc-01'],
  ['frontend/tradelink/quotation-print.js','./approval-policy.js']
 ];
 for(const [file,specifier,expected=tag] of imports){
  const source=read(file);
  if(file==='index.html'){
   const version=source.match(/frontend\/app\.js\?v=([^"]+)/)?.[1];
   for(const release of [tag,creator,repository,approval,selection,snapshotRelease,
    'cp-tl-shared-visibility-02-20261210-cp-tl-use-time-02a-20261210-cp-tl-use-time-ui-01-20261210',
    'cp-tl-use-time-03a-20261210','cp-tl-quote-layout-01','cp-tl-rich-desc-01'])
    assert.ok(version?.includes(release),file+' must include '+release);
  }else assert.ok(source.includes("'"+specifier+'?v='+expected+"'")||
   source.includes('"'+specifier+'?v='+expected+'"'),
   file+' must request the current '+specifier);
  assert.ok(!source.includes("'"+specifier+"'"),
   file+' must not request an unversioned '+specifier);
 }
});
