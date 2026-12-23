import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boardTable} from '../presentation/presentation.js';
import {positionQuickColumnPicker} from '../presentation/status-picker.js';
const app=readFileSync('frontend/app.js','utf8');
const css=readFileSync('frontend/board/presentation/monday-board.css','utf8');
test('add column uses a single rotatable SVG and starts collapsed',()=>{
 const html=boardTable({columns:[{key:'record',title:'Item'}],addColumn:true,virtualize:false});
 assert.match(html,/data-action="board-add-column"[^>]*aria-expanded="false"[^>]*><svg class="mb111-add-icon"/);
 assert.match(html,/M12 4v16M4 12h16/);
 assert.match(app,/trigger\.setAttribute\('aria-expanded','true'\)/);
 assert.match(app,/previous\.setAttribute\('aria-expanded','false'\)/);
});
test('fixed button geometry, icon-only rotation, reduced motion',()=>{
 const patch=css.split('/* Revision 111')[1];
 assert.match(patch,/width:24px!important;min-width:24px!important;max-width:24px!important;height:24px!important;min-height:24px!important;max-height:24px!important/);
 assert.match(patch,/:hover,\n[^\n]*\[aria-expanded="true"\] \{background:/);
 assert.match(patch,/\[aria-expanded="true"\] \.mb111-add-icon \{transform:rotate\(45deg\);\}/);
 assert.match(patch,/prefers-reduced-motion:reduce/);
});
function simulate({header=true,visible=true,covered=false}={}){
 const attrs=new Map(),style=new Map();
 const trigger={matches:()=>header,contains:x=>x===trigger,getBoundingClientRect:()=>({left:650,right:674,top:40,bottom:64,width:24,height:24}),ownerDocument:{defaultView:{innerWidth:920,innerHeight:680},elementFromPoint:()=>visible?trigger:null}};
 const popup={getBoundingClientRect:()=>({width:374,height:488,left:covered?640:272,right:covered?1014:646,top:36,bottom:524}),toggleAttribute:(k,v)=>attrs.set(k,v),style:{setProperty:(k,v)=>style.set(k,v)}};
 positionQuickColumnPicker(popup,trigger);return attrs;
}
test('only a reachable header trigger replaces the separate close button',()=>{
 assert.equal(simulate().get('data-mb111-header-close'),true);
 assert.equal(simulate({header:false}).get('data-mb111-header-close'),false);
 for(const options of [{visible:false},{covered:true}]){
  const attrs=simulate(options);assert.equal(attrs.get('data-mb111-header-close'),false);assert.equal(attrs.get('data-mb108-close-inside'),true);
 }
});
