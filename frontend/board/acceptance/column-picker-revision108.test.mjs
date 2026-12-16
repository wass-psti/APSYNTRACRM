import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {positionQuickColumnPicker} from '../presentation/status-picker.js';
const app=readFileSync('frontend/app.js','utf8'),css=readFileSync('frontend/board/presentation/monday-board.css','utf8');
function place(w,h,pw,ph,x,y){const attrs=new Map(),styles=new Map();positionQuickColumnPicker({getBoundingClientRect:()=>({width:pw,height:ph}),toggleAttribute:(k,v)=>attrs.set(k,v),style:{setProperty:(k,v)=>styles.set(k,v)}},{getBoundingClientRect:()=>({left:x,top:y}),ownerDocument:{defaultView:{innerWidth:w,innerHeight:h}}});return {attrs,styles};}
test('column picker opens to the left of header plus, with room for close',()=>{const {attrs,styles}=place(920,680,374,488,650,40);assert.equal(styles.get('left'),'272px');assert.equal(styles.get('top'),'36px');assert.equal(attrs.get('data-mb108-close-inside'),false);});
test('narrow screens keep the close button inside the picker and the menu visible',()=>{const {attrs,styles}=place(360,550,336,488,310,500);assert.equal(attrs.get('data-mb108-close-inside'),true);assert.equal(styles.get('left'),'8px');assert.equal(styles.get('top'),'54px');});
test('custom search opts out of both global enhancers',()=>{assert.match(app,/class="mb107-column-search" data-aps-search-native data-aps-input-native/);assert.match(app,/search\.focus\(\{preventScroll:true\}\)/);});
test('footer is centered; unsupported types retain disabled markup',()=>{assert.match(css,/board-quick-picker-more \{display:flex!important;align-items:center!important;justify-content:center!important;text-align:center!important/);assert.match(app,/disabled\?' disabled title=/);assert.match(app,/disabled:!x\.type/);});
