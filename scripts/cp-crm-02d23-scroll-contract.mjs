import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {observeVisibleScroll} from './cp-crm-02d23-visible-scroll.mjs';
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
try{
 const page=await browser.newPage({viewport:{width:390,height:420}});
 await page.setContent('<style>body{margin:0}table{border-collapse:collapse;width:100%}td{height:44px} .hidden{display:none}</style><table data-group-id="A"><tbody>'+Array.from({length:48},(_,i)=>'<tr aria-rowindex="'+(i+2)+'" data-bulk-row="r'+i+'"><td>row '+i+'</td></tr>').join('')+'</tbody></table>');
 const proof=await page.evaluate(observeVisibleScroll,{offset:20,groupId:'A',expectedId:'r20'});
 assert.equal(proof.second.id,'r20');assert.equal(proof.noMotion,false);assert.ok(proof.events.some(e=>e.trusted&&Math.abs(e.y-proof.targetY)<=1));assert.ok(proof.first.visible&&proof.second.visible);assert.ok(proof.second.raf>proof.first.raf);assert.ok(Math.abs(proof.geometry.scrollY-proof.targetY)<=1);
 const same=await page.evaluate(observeVisibleScroll,{offset:20,groupId:'A',expectedId:'r20'});
 assert.equal(same.noMotion,true);assert.ok(same.first.visible&&same.second.visible);assert.ok(Math.abs(same.initialY-same.targetY)<=1);
 const start=await page.evaluate(observeVisibleScroll,{offset:0,groupId:'A',expectedId:'r0'});assert.equal(start.geometry.scrollY,0);assert.ok(start.events.some(e=>e.trusted));
 await assert.rejects(page.evaluate(observeVisibleScroll,{offset:20,groupId:'A',expectedId:'foreign',timeout:150}),/timed out/);
 await assert.rejects(page.evaluate(observeVisibleScroll,{offset:20,groupId:'missing',expectedId:'r20',timeout:150}),/missing native/);
 await page.locator('[data-bulk-row=r20]').evaluate(e=>e.classList.add('hidden'));
 await assert.rejects(page.evaluate(observeVisibleScroll,{offset:20,groupId:'A',expectedId:'r20',timeout:150}),/timed out/);
 const virtualMarkup=(height=720)=>'<style>body{margin:0}table{border-collapse:collapse;width:100%}tr:not(.board-virtual-spacer) td{height:39px;padding:0}</style><table data-board-virtual data-group-id="V" aria-rowcount="61"><tbody><tr class="board-virtual-spacer" height="360"><td></td></tr>'+Array.from({length:30},(_,i)=>'<tr aria-rowindex="'+(i+12)+'" data-bulk-row="v'+(i+10)+'"><td>row '+(i+10)+'</td></tr>').join('')+'<tr class="board-virtual-spacer" height="'+height+'"><td></td></tr></tbody></table>';
 await page.setContent(virtualMarkup());await page.evaluate(()=>scrollTo(0,0));
 const v=await page.evaluate(observeVisibleScroll,{offset:20,groupId:'V',expectedId:'v20'});
 assert.equal(v.placement.pitch,36);assert.equal(v.placement.physicalRowHeight,39);assert.equal(v.placement.abovePitch,36);assert.equal(v.placement.belowPitch,36);
 assert.equal(v.requested,720);assert.ok(v.first.visible&&v.second.visible&&v.events.some(e=>e.trusted&&e.y===v.targetY));
 await page.setContent(virtualMarkup(780));await assert.rejects(page.evaluate(observeVisibleScroll,{offset:20,groupId:'V',expectedId:'v20'}),/invalid logical pitch/);
 console.log('VISIBLE_SCROLL_BROWSER_CONTRACTS_PASS 8',JSON.stringify({moved:proof,stationary:same,restored:start,virtual:v}));
}finally{await browser.close();}
