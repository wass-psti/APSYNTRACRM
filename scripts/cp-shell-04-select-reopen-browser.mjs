#!/usr/bin/env node
/* CP-SHELL-04 browser acceptance for the TimeTracker Clock "Work Location" dropdown.
 * Bug: the first tap opened the list, then a background re-render (window-focus refresh)
 * replaced the select and the list disappeared, so a second tap was needed.
 * Checks, against the real select-experience.js in Chromium:
 *  - a list that is open when its select is replaced re-opens on the replacement;
 *  - choosing an option then updates the new select;
 *  - a closed list stays closed across re-renders, and an old close is not replayed.
 * Floating UI positioning is stubbed so the check runs without the CDN. */
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const repo=fileURLToPath(new URL('..',import.meta.url));
const card=`<label for="tt-location-select">Work Location<select id="tt-location-select" name="tt-location-select">
<option value="">Choose a work location</option><option>Office-Base Duty</option><option>Field Duty</option><option>Work From Home</option></select></label>`;
const page0=`<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head>
<body><div id="app"><main class="main"><section id="clock-card">${card}</section></main></div>
<script type="module">
import {startSelectExperience} from '/frontend/select-experience.js';
const lib={computePosition:async()=>({x:0,y:0,placement:'bottom-start',middlewareData:{}}),autoUpdate:()=>()=>{},
 offset:()=>({}),flip:()=>({}),shift:()=>({}),size:()=>({})};
startSelectExperience(document.body,{loadFloating:async()=>lib});
// Stands in for the TimeTracker focus refresh: the Clock card is rendered again from a template.
window.rerender=()=>{document.getElementById('clock-card').innerHTML=${JSON.stringify(card)};};
</script></body></html>`;
const types={'.js':'text/javascript','.css':'text/css'};
const server=createServer(async(req,res)=>{const path=decodeURIComponent(req.url.split('?')[0]);
 if(path==='/'){res.setHeader('Content-Type','text/html');return res.end(page0);}
 try{res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(await readFile(join(repo,path)));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:chromium.executablePath()});
 const page=await browser.newPage({viewport:{width:900,height:700}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 const trigger=page.locator('#clock-card .aps-select-trigger');
 const list=page.locator('.aps-select-listbox.is-open[role="listbox"]');
 await trigger.waitFor();
 // First tap opens the list; the background refresh then replaces the select.
 await trigger.click();
 await list.waitFor();
 const firstTrigger=await trigger.elementHandle();
 await page.evaluate(()=>window.rerender());
 await page.waitForFunction(old=>{const t=document.querySelector('#clock-card .aps-select-trigger');return t&&t!==old;},firstTrigger);
 await list.waitFor({timeout:2000});
 assert.equal(await list.count(),1,'the list is open again after the re-render');
 assert.equal(await trigger.getAttribute('aria-expanded'),'true');
 // The open list belongs to the replacement select, so choosing works on the first tap.
 await list.getByRole('option',{name:'Field Duty'}).click();
 assert.equal(await page.locator('#tt-location-select').inputValue(),'Field Duty');
 assert.equal(await list.count(),0);
 // A closed list stays closed when the card re-renders.
 await page.evaluate(()=>window.rerender());
 await page.waitForTimeout(300);
 assert.equal(await list.count(),0,'re-render does not open a closed list');
 // An open list that is replaced long after it opened is re-opened only within the window.
 await trigger.click();await list.waitFor();
 await page.keyboard.press('Escape');
 assert.equal(await list.count(),0);
 await page.waitForTimeout(1700);
 await page.evaluate(()=>window.rerender());
 await page.waitForTimeout(300);
 assert.equal(await list.count(),0,'no stale re-open');
 assert.deepEqual(errors,[]);
 console.log('PASS: Work Location dropdown survives a background re-render on the first tap; choice applies to the new select; closed lists stay closed');
}finally{await browser?.close();server.close();}
