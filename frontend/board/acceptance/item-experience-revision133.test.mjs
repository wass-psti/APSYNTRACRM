import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindItemDrawerWidth} from '../presentation/item-experience.js';
const css=readFileSync(new URL('../presentation/monday-board.css',import.meta.url),'utf8');
test('drawer follows actual header bottom on resize, scroll and observer notifications',()=>{
 let bottom=54,width=1543,observerCallback,disconnected=false;
 const listeners=new Map(),observed=[],values=new Map();
 const win={innerWidth:1920,innerHeight:1000,ResizeObserver:class{constructor(fn){observerCallback=fn;}observe(el){observed.push(el);}disconnect(){disconnected=true;}},addEventListener:(k,fn,capture)=>listeners.set(k,{fn,capture}),removeEventListener:(k,fn,capture)=>{assert.deepEqual(listeners.get(k),{fn,capture});listeners.delete(k);}};
 const header={getBoundingClientRect:()=>({bottom})};
 const board={querySelector:s=>{assert.equal(s,':scope > .topbar');return header;},getBoundingClientRect:()=>({width})};
 const host={ownerDocument:{defaultView:win},style:{setProperty:(k,v)=>values.set(k,v)}};
 const dispose=bindItemDrawerWidth(host,board);
 assert.equal(values.get('--mb133-drawer-top'),'54px');assert.equal(values.get('--mb132-drawer-width'),'797px');assert.deepEqual(observed,[board,header]);
 bottom=71.25;observerCallback();assert.equal(values.get('--mb133-drawer-top'),'72px');
 bottom=-10;listeners.get('scroll').fn();assert.equal(values.get('--mb133-drawer-top'),'0px');
 win.innerWidth=390;win.innerHeight=780;bottom=65;listeners.get('resize').fn();assert.equal(values.get('--mb132-drawer-width'),'390px');assert.equal(values.get('--mb133-drawer-top'),'65px');
 dispose();assert.ok(disconnected);assert.equal(listeners.size,0);
});
test('header is sticky only with item drawer open and drawer ends at viewport bottom',()=>{
 assert.match(css,/body:has\(>\.mb129-backdrop\)[^{}]+> \.topbar\{\s*position:sticky!important;top:0!important/);
 assert.match(css,/inset:var\(--mb133-drawer-top,0px\) 0 0 auto!important/);
 assert.match(css,/height:calc\(100dvh - var\(--mb133-drawer-top,0px\)\)!important/);
});
test('opened item uses separate light-blue token, not saturated active accent',()=>{
 assert.match(css,/--mb-active:#0073ea;\s*--mb-item-open:#cce5ff;/);
 assert.match(css,/--mb-active:#2789eb;\s*--mb-item-open:#314c70;/);
 assert.match(css,/tr\.mb129-open-row\[aria-rowindex\] td:not\(\.board-status-click-cell\)\{background:var\(--mb-item-open,#cce5ff\)!important/);
 assert.doesNotMatch(css,/tr\.mb129-open-row[^{}]*\{background:var\(--mb-active/);
});
