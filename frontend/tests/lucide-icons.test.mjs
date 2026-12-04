import test from 'node:test';
import assert from 'node:assert/strict';
import {LUCIDE_ICON_NAMES,lucideNodes,lucideMarkup} from '../lucide-icons.js';
import {oiIcon,ORDER_INTAKE_ICON_NAMES} from '../order-intake-icons.js';
import {lucideIconNodes} from '../action-menu-experience.js';

test('shared pinned registry preserves all 30 Order Intake icons and renderer contracts',()=>{
 assert.equal(LUCIDE_ICON_NAMES.length,30);
 assert.deepEqual(ORDER_INTAKE_ICON_NAMES,LUCIDE_ICON_NAMES);
 for(const name of LUCIDE_ICON_NAMES){
  assert.ok(lucideNodes(name).length>0,name);
  assert.ok(oiIcon(name).endsWith(lucideMarkup(name)+'</svg>'),name);
  assert.match(oiIcon(name),/aria-hidden="true" focusable="false"/);
 }
});

test('compatible global action icons consume canonical geometry',()=>{
 for(const [action,canonical] of Object.entries({x:'x',users:'users','columns-3':'columns-3','check-square':'square-check'})){
  assert.deepEqual(lucideIconNodes(action),lucideNodes(canonical));
 }
 assert.deepEqual(lucideIconNodes('ellipsis-vertical').map(([,attrs])=>attrs.r),[1.5,1.5,1.5]);
});

test('registry lookups return independent node copies and ignore unknown names',()=>{
 const nodes=lucideNodes('x');
 nodes[0][1].d='changed';
 assert.notEqual(lucideNodes('x')[0][1].d,'changed');
 for(const name of ['__proto__','constructor','<script>','not-an-icon']){
  assert.deepEqual(lucideNodes(name),[]);
  assert.equal(lucideMarkup(name),'');
  assert.equal(oiIcon(name),'');
 }
});
