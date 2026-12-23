/** Verify the real title cell keeps its row and adjacent actions still during editing. */
import assert from 'node:assert/strict';

export const readTitleGeometry=row=>row.evaluate(node=>{
 const cell=node.querySelector('td.board-frozen-column'),box=cell.getBoundingClientRect();
 const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x-box.x,y:r.y-box.y,w:r.width,h:r.height};};
 const input=cell.querySelector('[data-inline-cell-form] input[name=value]');
 return {rowHeight:node.getBoundingClientRect().height,
  detail:rect(cell.querySelector('.board-item-open')),toggle:rect(cell.querySelector('.r135-toggle')),
  input:input?rect(input):null,outline:input?getComputedStyle(input).outlineStyle:null};
});

export function assertTitleGeometry(before,during){
 assert.ok(Math.abs(before.rowHeight-during.rowHeight)<=1,'Active row height changed');
 for(const key of ['detail','toggle'])for(const metric of ['x','y','w','h'])
  assert.ok(Math.abs(before[key][metric]-during[key][metric])<=1,key+' moved '+metric);
 assert.ok(during.input.w>0&&during.input.h>0,'Editor must remain visible');
 assert.ok(during.input.x>=during.toggle.x+during.toggle.w-1,'Editor overlaps subitem control');
 assert.ok(during.input.x+during.input.w<=during.detail.x+1,'Editor overlaps details control');
 assert.ok(during.input.y>=-1&&during.input.y+during.input.h<=during.rowHeight+1,'Editor extends outside row');
 assert.equal(during.outline,'none','Only one focus border should render');
}
