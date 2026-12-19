import assert from 'node:assert/strict';
import test from 'node:test';
import {
 parseTradeLinkDraftForm,
 renderTradeLinkDraftLineItem,
 restoreTradeLinkPendingSave
} from '../tradelink-draft-workspace.js';
import {
 TRADELINK_MAX_DESCRIPTION_CHARS
} from '../tradelink/limits.js';
import {
 createRecoverySnapshot,
 validateRecoverySnapshot
} from '../tradelink/draft-recovery-state.js';

const longDescription='D'.repeat(TRADELINK_MAX_DESCRIPTION_CHARS);
const userId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const workspaceId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const instanceId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';

test('TradeLink item and note editors expose 20,000 characters in all six modules',()=>{
 for(const type of ['esi','packing','delivery','payment','quotation','po']){
  const html=renderTradeLinkDraftLineItem({
   id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
   kind:'item',description:longDescription,quantity:1,unitPrice:1
  },type);
  assert.match(html,/maxlength="20000"/,type);
  assert.match(html,new RegExp(longDescription.slice(0,40)));
  const noteHtml=renderTradeLinkDraftLineItem({
   id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',kind:'note',description:longDescription
  },type);
  assert.match(noteHtml,/maxlength="20000"/,type+' note');
 }
});

test('TradeLink frontend parser accepts 20,000-character item descriptions',()=>{
 const fields=new Map([
  ['documentType','quotation'],['documentNumber','Q-CAPACITY-QA'],
  ['lineDescription',longDescription],['lineQuantity','1'],
  ['lineUnitPrice','1'],['lineKind','item']
 ]);
 const draft=parseTradeLinkDraftForm(fields,{purpose:'save'});
 assert.equal(draft.items[0].description.length,20000);
});

test('TradeLink frontend parser rejects descriptions above 20,000 characters',()=>{
 const fields=new Map([
  ['documentType','quotation'],['documentNumber','Q-CAPACITY-QA'],
  ['lineDescription',longDescription+'X'],['lineQuantity','1'],
  ['lineUnitPrice','1'],['lineKind','item']
 ]);
 assert.throws(()=>parseTradeLinkDraftForm(fields,{purpose:'save'}),/Line item requires description/);
});

test('TradeLink pending-save recovery restores expanded descriptions',()=>{
 const pending={itemsStoredInLines:true,command:{draft:{documentType:'quotation'}}};
 const lines=[{id:'line-1',kind:'item',description:longDescription,quantity:'1',unitPrice:'1'}];
 const restored=restoreTradeLinkPendingSave(pending,lines);
 assert.equal(restored.command.draft.items[0].description.length,20000);
 assert.throws(()=>restoreTradeLinkPendingSave(pending,[{...lines[0],description:longDescription+'X'}]),/Saved recovery line identity or description is invalid/);
});

test('TradeLink recovery accepts expanded descriptions and rejects overflow',()=>{
 const snapshot=createRecoverySnapshot({
  userId,workspaceId,documentType:'quotation',instanceId,
  fields:{documentType:'quotation'},
  lines:[{id:'line-1',kind:'item',description:longDescription,quantity:'1',unitPrice:'1'}]
 });
 assert.equal(validateRecoverySnapshot(snapshot).lines[0].description.length,20000);
 const oversized={...snapshot,lines:[{...snapshot.lines[0],description:longDescription+'X'}]};
 assert.throws(()=>validateRecoverySnapshot(oversized),/Invalid recovery snapshot/);
});
