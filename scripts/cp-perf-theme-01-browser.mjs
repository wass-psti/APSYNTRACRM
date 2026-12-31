/** CP-PERF-THEME-01 — a 200-row board in both themes: a click re-styles its own surroundings, not the page.
 * Counts elements, not milliseconds, so a slow machine cannot fail it. */
import assert from 'node:assert/strict';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
const ROWS=200;
const setup=app=>{const base=app.items[0];app.items.length=0;app.values.length=0;for(let i=0;i<ROWS;i++){const item={...base,id:app.id(1000+i),title:'Order '+(i+1),group_id:app.groups[i%2].id,position:i};app.items.push(item);app.values.push({item_id:item.id,column_id:app.id(10),value:i%3?'done':'in_progress'});}app.board.item_count=ROWS;};
const browser=await launchFixtureBrowser();
try{for(const theme of ['light','dark']){
 const app=await openBoardApp(browser,{theme,setup}),page=app.page;
 await page.locator('tr[data-bulk-row]').first().waitFor();await page.waitForTimeout(2500);
 const restyled=async(name,act)=>{
  await browser.startTracing(page,{categories:['devtools.timeline']});
  await page.evaluate(act);await page.waitForTimeout(400);
  const events=JSON.parse((await browser.stopTracing()).toString()).traceEvents;
  const count=Math.max(0,...events.filter(e=>e.name==='UpdateLayoutTree').map(e=>e.args?.elementCount||0));
  assert.ok(count<900,`${theme}: ${name} re-styled ${count} elements`);return name+' '+count;
 };
 const counts=[
  await restyled('open a menu',()=>document.querySelector('.mb80-group-menu summary').click()),
  await restyled('close it',()=>{document.querySelector('.mb80-group-menu').open=false;}),
  await restyled('tick a row',()=>document.querySelector('.board-row-select').click()),
  await restyled('add an input',()=>{const input=document.createElement('input');document.querySelector('tr[data-bulk-row]').cells[1].append(input);})
 ];
 const state=await page.evaluate(()=>({live:document.querySelector('.main').classList.contains('mb-board-live'),app:document.getElementById('app').classList.contains('on-boards'),
  cells:document.querySelectorAll('.board-table-custom [class*="aps-dk-"]').length,
  icons:[...document.querySelectorAll('.board-customize-toolbar summary svg[stroke="currentColor"]')].filter(svg=>svg.getBoundingClientRect().width).map(svg=>getComputedStyle(svg.querySelector('path,circle,rect')).stroke===getComputedStyle(svg).color)}));
 assert.deepEqual([state.live,state.app,state.cells],[true,true,0]);assert.ok(state.icons.length>=3&&state.icons.every(Boolean),'toolbar icons use the text color');
 // Board tables style themselves in dark mode: the shared hover tint must not be a light grey there.
 const tint=await page.evaluate(()=>getComputedStyle(document.querySelector('.main')).getPropertyValue('--mb-hover').trim());
 if(theme==='dark')assert.equal(tint,'rgba(255,255,255,.12)');
 // A long group draws the rows near the screen; scrolling keeps the ones it has.
 const groups=await page.evaluate(()=>[...document.querySelectorAll('table[data-board-virtual]')].map(table=>[table.getAttribute('aria-rowcount'),table.querySelectorAll('tr[data-bulk-row]').length]));
 assert.deepEqual(groups.map(([total])=>total),['101','101']);assert.ok(groups.every(([,drawn])=>drawn<=66),JSON.stringify(groups));
 const seen=await page.evaluate(async()=>{
  const frame=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))),box=document.scrollingElement,table=document.querySelector('table[data-board-virtual]');
  const wait=async()=>{for(let i=0;i<3;i++)await frame();},gaps=[];let kept=0,steps=0;
  for(let y=0;y<4200;y+=150){
   const before=[...table.querySelectorAll('tr[data-bulk-row]')];scrollTo(0,y);await wait();
   const rows=[...table.querySelectorAll('tr[data-bulk-row]')];kept+=before.filter(row=>rows.includes(row)).length/before.length;steps++;
   const numbers=rows.map(row=>Number(row.getAttribute('aria-rowindex')));if(numbers.some((n,i)=>i&&n!==numbers[i-1]+1))gaps.push('order at '+y);
   for(let at=200;at<innerHeight-20;at+=90){const hit=document.elementFromPoint(700,at);if(hit?.closest('.board-virtual-spacer'))gaps.push('empty at '+y+'/'+at);}
  }
  const height=table.tBodies[0].getBoundingClientRect().height;scrollTo(0,0);await wait();
  return {gaps,kept:kept/steps,height,back:table.tBodies[0].getBoundingClientRect().height,first:table.querySelector('tr[data-bulk-row]').getAttribute('aria-rowindex'),ticked:document.querySelector('.board-row-select').checked,scrolled:box.scrollHeight>4000};
 });
 assert.deepEqual([seen.gaps,seen.first,seen.ticked,seen.scrolled],[[],'2',true,true]);assert.ok(seen.kept>.75,'rows kept while scrolling: '+seen.kept);assert.ok(Math.abs(seen.height-seen.back)<2);
 // Marks follow navigation, both ways.
 await page.evaluate(()=>{location.hash='#/overview';});await page.waitForFunction(()=>!document.querySelector('.main').classList.contains('mb-board-live')&&!document.getElementById('app').classList.contains('on-boards'));
 await page.evaluate(()=>{location.hash='#/settings';});await page.waitForFunction(()=>document.querySelector('.shell').classList.contains('has-settings'));
 assert.deepEqual(app.errors,[]);console.log('PERF_THEME_01_PASS '+theme+' ('+counts.join(', ')+')');await app.close();
}}finally{await browser.close();}
