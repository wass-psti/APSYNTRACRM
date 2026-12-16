import test from 'node:test';
import assert from 'node:assert/strict';
import {itemDrawerWidth,itemDrawerMarkup,bindItemDrawerWidth} from '../presentation/item-experience.js';
import {isFormField} from '../../input-experience.js';
test('drawer uses visible workspace, not full viewport; mobile fills screen',()=>{
 assert.equal(itemDrawerWidth(1543,1920),797);assert.equal(itemDrawerWidth(1568,1920),810);assert.equal(itemDrawerWidth(360,390),390);assert.equal(itemDrawerWidth(0,1543),797);assert.equal(itemDrawerWidth(450,900),450);
});
test('native title opts out of form enhancement, updates remain truthful and details stay accessible in activity tab',()=>{
 const html=itemDrawerMarkup({item:{title:'USD'},editable:true,collaboration:{status:'LOCKED'},summary:'authorized metadata'});
 assert.match(html,/data-aps-input-native data-mb129-title/);
 assert.match(html,/data-mb129-page="activity"[^>]*>[\s\S]*<details class="mb129-summary">[\s\S]*authorized metadata/);
 assert.doesNotMatch(html.split('data-mb129-page="files"')[0],/mb129-summary|No updates yet/);
 assert.match(html,/Updates unavailable/);
 assert.match(html,/<textarea disabled/);
 const nativeInput={tagName:'INPUT',type:'text',hasAttribute:k=>k==='data-aps-input-native'};
 assert.equal(isFormField(nativeInput),false);
});
test('workspace resize recomputes drawer width and closing disconnects observer',()=>{
 let width=1543,resize,observed=false,disconnected=false,removed=false,value;
 const win={innerWidth:1920,ResizeObserver:class{constructor(fn){this.fn=fn;}observe(){observed=true;}disconnect(){disconnected=true;}},addEventListener:(k,fn)=>{resize=fn;},removeEventListener:(k,fn)=>{removed=fn===resize;}};
 const host={ownerDocument:{defaultView:win},style:{setProperty:(k,v)=>{assert.equal(k,'--mb132-drawer-width');value=v;}}};
 const dispose=bindItemDrawerWidth(host,{getBoundingClientRect:()=>({width})});assert.equal(value,'797px');assert.ok(observed);width=1700;resize();assert.equal(value,'878px');dispose();assert.ok(disconnected&&removed);
});
