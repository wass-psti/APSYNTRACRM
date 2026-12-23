import test from 'node:test';
import assert from 'node:assert/strict';
import {LUCIDE_ICON_NAMES,lucideNodes,lucideMarkup} from '../lucide-icons.js';
import {oiIcon,ORDER_INTAKE_ICON_NAMES} from '../order-intake-icons.js';
import {lucideIconNodes} from '../action-menu-experience.js';

test('shared pinned registry preserves the 30 Order Intake icons and adds canonical sidebar icons',()=>{
 assert.equal(ORDER_INTAKE_ICON_NAMES.length,30);
 assert.deepEqual(LUCIDE_ICON_NAMES.slice(0,ORDER_INTAKE_ICON_NAMES.length),ORDER_INTAKE_ICON_NAMES);
 for(const name of ['ticket','clock','fuel','link','map-pin','message-square','headset','wrench','compass','building-2','package-search','messages-square','clipboard-check','briefcase','star','arrow-left','house','shield-check','circle-check','list','log-out','settings','chart-no-axes-column','book-open']){
  assert.ok(LUCIDE_ICON_NAMES.includes(name),name);
 }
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

test('Fund Tracker additions retain canonical shared icon ordering',()=>{
 for(const name of ['eye','upload','paperclip','send','calendar','user','trash-2','square-pen','at-sign']){
  assert.ok(LUCIDE_ICON_NAMES.indexOf(name)>=ORDER_INTAKE_ICON_NAMES.length,name);
  assert.ok(lucideMarkup(name).length>0,name);
 }
});
