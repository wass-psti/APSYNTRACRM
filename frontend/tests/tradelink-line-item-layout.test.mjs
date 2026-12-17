import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderTradeLinkDraftLineItem} from '../tradelink-draft-workspace.js';

const css=readFileSync(new URL('../tradelink-ui-refresh.css',import.meta.url),'utf8');

test('Delivery Receipt line fields occupy distinct desktop grid columns',()=>{
 const columns={
  description:3,quantity:4,price:5,unit:6,serial:7,total:8,actions:9
 };
 for(const [field,column] of Object.entries(columns)){
  const selector={
   description:'.tl-ref-item-description',
   quantity:'.tl-ref-item-quantity',
   price:'.tl-ref-item-price',
   unit:'.tl-ref-item-unit',
   serial:':has([name="lineSerialNumber"])',
   total:'.tl-ref-item-total',
   actions:'.tl-ref-item-actions'
  }[field];
  assert.match(css,new RegExp(''+selector.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[^}]*grid-area:\\s*1\\s*\\/\\s*'+column+'(?:\\s*\\/|\\s*;)'));
 }
});

test('Delivery Receipt tablet and mobile layouts move serial, total and actions to separate rows',()=>{
 assert.match(css,/@media\(max-width:980px\)[\s\S]*?\.tl-ref-item-actions\{grid-area:4 \/ 3 \/ 5 \/ -1/);
 assert.match(css,/@media\(max-width:760px\)[\s\S]*?\.tl-ref-item-unit\{grid-area:3 \/ 1 \/ 4 \/ 2/);
 assert.match(css,/@media\(max-width:760px\)[\s\S]*?\.tl-draft-field:has\(\[name="lineSerialNumber"\]\)\{grid-area:3 \/ 2 \/ 4 \/ 3/);
 assert.match(css,/@media\(max-width:760px\)[\s\S]*?\.tl-ref-item-actions\{grid-area:4 \/ 2 \/ 5 \/ 3/);
});

test('Hidden pricing fields remain hidden despite the line-field display rules',()=>{
 assert.match(css,/\.tl-reference-line-item>\.tl-draft-field\[hidden\][\s\S]*?display:none!important/);
});

test('Delivery Receipt still renders price, unit, serial, total and independent row actions',()=>{
 const html=renderTradeLinkDraftLineItem({
  id:'line-1',kind:'item',description:'Test shipment',quantity:'2',
  unitPrice:'125.50',unit:'pcs',serialNumber:'SERIAL-01'
 },'delivery','PHP',0,true);
 for(const name of ['lineDescription','lineQuantity','lineUnitPrice','lineUnit','lineSerialNumber']){
  assert.match(html,new RegExp('name="'+name+'"'));
 }
 assert.match(html,/data-tradelink-line-total/);
 assert.match(html,/data-action="tradelink-draft-remove-line"/);
});
