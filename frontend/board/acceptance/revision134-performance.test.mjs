import test from 'node:test';
import assert from 'node:assert/strict';
import {installItemRowMenu} from '../presentation/item-experience.js';
import {observePinOffsets} from '../presentation/toolbar-pin-columns.js';
import {readFileSync} from 'node:fs';
function setup(){
 const listeners={},attrs={},frames=new Map();let id=0,options=0,reads=0,enabled=true;
 const grid={getBoundingClientRect(){reads++;return {left:100};}};
 const makeRow=(key,top)=>({isConnected:true,dataset:{bulkRow:key},classList:{add(){},remove(){}},closest:()=>grid,querySelector:()=>({getAttribute:()=>key}),getBoundingClientRect(){reads++;return {top,bottom:top+36,height:36};}});
 const a=makeRow('a',100),b=makeRow('b',136);
 const button={style:{},setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],contains:t=>t===button,addEventListener:(k,fn)=>listeners[k]=fn};
 const target=row=>({closest:()=>row});const ta=target(a),tb=target(b);
 const doc={defaultView:{innerWidth:1000,innerHeight:800,requestAnimationFrame:fn=>{frames.set(++id,fn);return id;},cancelAnimationFrame:k=>frames.delete(k),addEventListener(){}},createElement:()=>button,body:{append(){}},addEventListener:(k,fn)=>listeners[k]=fn};
 const root={ownerDocument:doc,contains:t=>[ta,tb,a,b].includes(t),addEventListener(){}};
 const controller=installItemRowMenu(root,{getOptions:()=>{options++;return true;},open(){},enabled:()=>enabled});
 return {button,attrs,frames,controller,move:(t=ta)=>listeners.pointermove({target:t,clientX:110,clientY:120}),ta,tb,disable(){enabled=false;},tick(){const callbacks=[...frames.values()];frames.clear();callbacks.forEach(f=>f());},counts:()=>({options,reads})};
}
test('pointer bursts coalesce to latest row and a single geometry/option pass',()=>{
 const f=setup();for(let i=0;i<1000;i++)f.move();f.move(f.tb);assert.equal(f.frames.size,1);assert.deepEqual(f.counts(),{options:0,reads:0});f.tick();assert.deepEqual(f.counts(),{options:1,reads:2});assert.equal(f.attrs['aria-label'],'b');assert.equal(f.button.style.top,'142px');
});
test('reset cancels queued row work and inactive board never schedules it',()=>{
 const f=setup();f.move();f.controller.reset();assert.equal(f.frames.size,0);f.tick();assert.equal(f.button.hidden,true);f.disable();f.move();assert.equal(f.frames.size,0);assert.deepEqual(f.counts(),{options:0,reads:0});
});
test('pinned columns read all widths before writing and skip unchanged style values',()=>{
 let callback;const operations=[],values=new Map();const headers=[50,80].map(width=>({getBoundingClientRect(){operations.push('read');return {width};}}));
 const scroll={clientWidth:300};const table={dataset:{mb81PinCount:'2'},querySelectorAll:()=>headers,closest:()=>scroll,style:{getPropertyValue:k=>values.get(k)||'',setProperty(k,v){operations.push('write');values.set(k,v);}}};
 const root={querySelectorAll:()=>[table],ownerDocument:{defaultView:{ResizeObserver:class{constructor(fn){callback=fn;}observe(){}disconnect(){}}}}};
 const dispose=observePinOffsets(root);assert.deepEqual(operations,['read','read',...Array(6).fill('write')]);assert.equal(values.get('--mb81-offset-1'),'50px');operations.length=0;callback();assert.deepEqual(operations,['read','read']);dispose();
});
test('hover eligibility does not invoke preference/layout reconstruction',()=>{
 const source=readFileSync(new URL('../../app.js',import.meta.url),'utf8');const body=source.slice(source.indexOf('function ordinaryItemOptions('),source.indexOf('function openOrdinaryItemMenu('));assert.match(body,/hasActiveBoardLayoutScope\(\)/);assert.doesNotMatch(body,/activeBoardLayout\(|loadBoardLayout\(/);
});
