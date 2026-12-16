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
 const imports=[
  ['index.html','./frontend/app.js'],
  ['frontend/app.js','./tradelink-ui.js',selection+'-cp-crm-dropdown-02a2-20261205-cp-tl-shared-visibility-02-20261210-cp-tl-use-time-02a-20261210-cp-tl-use-time-ui-01-20261210-cp-tl-use-time-03a-20261210-cp-tl-react-02a-20261210-cp-signed-context-01a'-cp-tl-repeat-document-01a'],
  ['frontend/app.js','./tradelink-draft-workspace.js',snapshotRelease+'-cp-crm-dropdown-02a2-20261205-cp-tl-shared-visibility-02-20261210-cp-tl-use-time-02a-20261210-cp-tl-use-time-ui-01-20261210-cp-tl-use-time-03a-20261210-cp-tl-react-02a-20261210-cp-signed-context-01a-cp-tl-repeat-document-01a'],
  ['frontend/app.js','./tradelink-native.js',snapshotRelease+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a'],
  ['frontend/app.js','./tradelink-saved-document-output.js',snapshotRelease+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a'],
  ['frontend/tradelink-ui.js','./tradelink-application.js',selection+'-cp-crm-dropdown-02a2-20261205-cp-tl-shared-visibility-02-20261210-cp-tl-use-time-02a-20261210-cp-tl-use-time-ui-01-20261210-cp-tl-use-time-03a-20261210-cp-tl-react-02a-20261210-cp-signed-context-01a'-cp-tl-repeat-document-01a'],
  ['frontend/tradelink-application.js','./tradelink-draft-workspace.js',selection+'-cp-crm-dropdown-02a2-20261205-cp-tl-shared-visibility-02-20261210-cp-tl-use-time-02a-20261210-cp-tl-use-time-ui-01-20261210-cp-tl-use-time-03a-20261210-cp-tl-react-02a-20261210-cp-signed-context-01a'-cp-tl-repeat-document-01a'],
  ['frontend/tradelink-application.js','./tradelink-domain-client.js',tag+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a'],
  ['frontend/tradelink-draft-workspace.js','./tradelink-native.js',snapshotRelease+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a'],
  ['frontend/tradelink-draft-workspace.js','./tradelink/approval-policy.js'],
  ['frontend/tradelink-native.js','./tradelink-domain-client.js',snapshotRelease+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a'],
  ['frontend/tradelink-domain-client.js','./tradelink/approval-policy.js'],
  ['frontend/tradelink-saved-document-output.js','./tradelink-domain-client.js',snapshotRelease+'-cp-tl-use-time-03a-20261210-cp-signed-context-01a'],
  ['frontend/tradelink-saved-document-output.js','./tradelink/approval-policy.js'],
  ['frontend/tradelink-saved-document-output.js','./tradelink/quotation-print.js',snapshotRelease],
  ['frontend/tradelink/quotation-print.js','./approval-policy.js']
 ];
 for(const [file,specifier,expected=tag] of imports){
  const source=read(file);
  if(file==='index.html'){
   const version=source.match(/frontend\/app\.js\?v=([^"]+)/)?.[1];
   for(const release of [tag,creator,repository,approval,selection,snapshotRelease,'cp-tl-shared-visibility-02-20261210-cp-tl-use-time-02a-20261210-cp-tl-use-time-ui-01-20261210','cp-tl-use-time-03a-20261210'])
    assert.ok(version?.includes(release),file+' must include '+release);
  }else assert.ok(source.includes("'"+specifier+'?v='+expected+"'")||source.includes('"'+specifier+'?v='+expected+'"'),file+' must request the current '+specifier);
  assert.ok(!source.includes("'"+specifier+"'"),file+' must not request an unversioned '+specifier);
 }
});
