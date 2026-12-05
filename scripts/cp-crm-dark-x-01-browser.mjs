// CP-CRM-DARK-X-01 browser acceptance for frontend/dark-adapter.js with the real
// CSS bundle: light mode untouched, near-black dark mode for hard-coded light
// styles, live theme switching, new content, state changes, hover, shadow DOM,
// skipped regions, status tints, kept accent buttons and a large-table budget.
//   CHROME_PATH=/path/to/chrome node scripts/cp-crm-dark-x-01-browser.mjs [screenshot-dir]
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const repo=fileURLToPath(new URL('..',import.meta.url));
const shots=process.argv[2]||'';
// A stylesheet written the way older modules are: hard-coded light colours, no dark rules.
const legacyCss=`
.legacy{background:#f5f6f8;color:#1f2937;padding:16px;font:14px system-ui}
.legacy .card{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:12px;margin:8px 0;box-shadow:0 1px 2px rgba(16,24,40,.06)}
.legacy .muted{color:#6b7280}
.legacy .hero{background:linear-gradient(135deg,#f3f6fd 0%,#fff 60%);padding:12px}
.legacy .chip-ok{background:#dcfce7;color:#166534;border:1px solid #bbf7d0;padding:2px 8px;border-radius:99px}
.legacy .btn{background:#2563eb;color:#fff;border:0;padding:6px 10px}
.legacy .warn{background:#facc15;color:#1f2937;padding:6px 10px}
.legacy .row{background:#fff}.legacy .row:hover{background:#f3f4f6}
.legacy .row.is-selected{background:#e0e7ff;color:#312e81}
.legacy .ring{box-shadow:inset 0 0 0 1px #e5e7eb;padding:6px}
.legacy table{border-collapse:collapse}.legacy td{border:1px solid #e5e7eb;padding:2px 4px;background:#fff}
.legacy svg line{stroke:#e5e7eb}.legacy svg text{fill:#374151}
`;
const page0=`<!doctype html><html lang="en" data-aps-monday-theme="light"><head><meta charset="utf-8">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"><link rel="stylesheet" href="/legacy.css"></head>
<body><div id="app"><div class="legacy" id="legacy">
 <section class="card" id="card"><h3 id="title">Card title</h3><p class="muted" id="muted">Muted line</p>
  <span class="chip-ok" id="chip">Approved</span> <button class="btn" id="btn">Save</button> <span class="warn" id="warn">Warning</span></section>
 <div class="hero" id="hero">Gradient hero</div>
 <div class="ring" id="ring">Ring border</div>
 <div class="row" id="row" tabindex="0">Selectable row</div>
 <svg width="200" height="40" id="chart"><line x1="0" y1="20" x2="200" y2="20" id="grid"/><text x="4" y="14" id="label">Axis</text></svg>
 <div class="leaflet-container" id="map"><div class="card" id="map-card">Map tile</div></div>
 <div id="mount"></div>
</div></div>
<script type="module">
import {startDarkAdapter} from '/frontend/dark-adapter.js';
window.stopAdapter=startDarkAdapter(document,{cssHref:'/frontend/dark-adapter.css'});
window.ready=true;
</script></body></html>`;
const types={'.js':'text/javascript','.css':'text/css'};
const server=createServer(async(req,res)=>{
 const path=decodeURIComponent(req.url.split('?')[0]);
 if(path==='/'){res.setHeader('Content-Type','text/html');return res.end(page0);}
 if(path==='/legacy.css'){res.setHeader('Content-Type','text/css');return res.end(legacyCss);}
 try{res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(await readFile(join(repo,path)));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,chromiumSandbox:false,executablePath:process.env.CHROME_PATH||undefined});
const page=await browser.newPage({viewport:{width:1100,height:800}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/');
await page.waitForFunction(()=>window.ready);
const bg=id=>page.$eval('#'+id,el=>getComputedStyle(el).backgroundColor);
const fg=id=>page.$eval('#'+id,el=>getComputedStyle(el).color);
const tags=()=>page.evaluate(()=>document.querySelectorAll('[class*="aps-dk-"]').length);
const setTheme=t=>page.evaluate(t=>{document.documentElement.dataset.apsMondayTheme=t;},t);

// Light mode: nothing touched.
assert.equal(await tags(),0,'no tags in light mode');
assert.equal(await bg('card'),'rgb(255, 255, 255)');
if(shots)await page.screenshot({path:shots+'/adapter-light.png'});

// Dark mode: near-black palette.
await setTheme('dark');await page.waitForTimeout(50);
assert.equal(await bg('legacy'),'rgb(0, 0, 0)','light grey page becomes black');
assert.equal(await bg('card'),'rgb(22, 24, 28)','white card becomes #16181c');
assert.equal(await page.$eval('#card',el=>getComputedStyle(el).borderTopColor),'rgb(47, 51, 54)','light border becomes hairline');
assert.equal(await page.$eval('#card',el=>getComputedStyle(el).boxShadow),'rgba(16, 24, 40, 0.06) 0px 1px 2px 0px','dark shadows are kept');
assert.equal(await fg('title'),'rgb(231, 233, 234)','slate text becomes off-white');
assert.equal(await fg('muted'),'rgb(139, 145, 152)','grey text becomes muted');
assert.equal(await bg('chip'),'rgba(34, 197, 94, 0.16)','pastel status chip becomes a dark tint of its hue');
assert.equal(await fg('chip'),'rgb(94, 224, 143)','status text becomes a light tone of its hue');
assert.equal(await bg('btn'),'rgb(37, 99, 235)','saturated buttons are kept');
assert.equal(await bg('warn'),'rgb(250, 204, 21)','yellow fill kept');
assert.equal(await fg('warn'),'rgb(31, 41, 55)','dark text on a kept fill stays dark');
assert.equal(await page.$eval('#hero',el=>getComputedStyle(el).backgroundImage),'none','light gradient flattened');
assert.equal(await page.$eval('#ring',el=>getComputedStyle(el).boxShadow),'rgb(47, 51, 54) 0px 0px 0px 1px inset','light ring becomes hairline');
assert.equal(await page.$eval('#grid',el=>getComputedStyle(el).stroke),'rgb(47, 51, 54)','chart gridline darkened');
assert.equal(await page.$eval('#label',el=>getComputedStyle(el).fill),'rgb(231, 233, 234)','chart label lightened');
assert.equal(await bg('map-card'),'rgb(255, 255, 255)','maps keep their own colours');
if(shots)await page.screenshot({path:shots+'/adapter-dark.png'});

// New content is dark before it paints (tagged in the same task's microtask).
const sameTask=await page.evaluate(()=>new Promise(resolve=>{
 const el=document.createElement('div');el.className='card';el.id='late';el.innerHTML='<b class="muted">Late</b>';
 document.getElementById('mount').append(el);
 queueMicrotask(()=>queueMicrotask(()=>resolve(getComputedStyle(el).backgroundColor)));
}));
assert.equal(sameTask,'rgb(22, 24, 28)','new content tagged before paint');

// State change re-evaluates from the original colours.
await page.$eval('#row',el=>el.classList.add('is-selected'));await page.waitForTimeout(30);
assert.equal(await bg('row'),'rgba(29, 155, 240, 0.16)','light selection becomes a dark tint, still visibly selected');
assert.equal(await fg('row'),'rgb(179, 168, 255)','selected indigo text lightened');
await page.$eval('#row',el=>el.classList.remove('is-selected'));await page.waitForTimeout(30);
assert.equal(await bg('row'),'rgb(22, 24, 28)');

// Hover backgrounds stay dark.
await page.hover('#row');await page.waitForTimeout(80);
assert.equal(await bg('row'),'rgb(29, 31, 35)','hover uses the dark hover tone');
await page.mouse.move(1000,780);

// Open shadow roots get the adapter stylesheet and tags.
const shadowBg=await page.evaluate(()=>new Promise(resolve=>{
 const host=document.createElement('div');const shadow=host.attachShadow({mode:'open'});
 shadow.innerHTML='<style>.panel{background:#fff;color:#111827;padding:8px}</style><div class="panel" id="sp">Shadow panel</div>';
 document.getElementById('mount').append(host);
 setTimeout(()=>resolve([getComputedStyle(shadow.getElementById('sp')).backgroundColor,getComputedStyle(shadow.getElementById('sp')).color,Boolean(shadow.querySelector('link[data-aps-dark-adapter]'))]),300);
}));
assert.deepEqual(shadowBg,['rgb(22, 24, 28)','rgb(231, 233, 234)',true],'shadow DOM content adapted');

// Large table stays within budget and finishes.
const timing=await page.evaluate(()=>new Promise(resolve=>{
 const table=document.createElement('table');
 table.innerHTML=Array.from({length:500},(_,r)=>'<tr>'+Array.from({length:10},(_,c)=>'<td>'+r+'-'+c+'</td>').join('')+'</tr>').join('');
 const t0=performance.now();document.getElementById('mount').append(table);
 queueMicrotask(()=>{const sync=performance.now()-t0;
  const check=()=>{const left=[...table.querySelectorAll('td')].filter(td=>getComputedStyle(td).backgroundColor==='rgb(255, 255, 255)').length;
   if(left===0)resolve({sync,total:performance.now()-t0});else requestAnimationFrame(check);};
  check();});
}));
console.log('5,000-cell table: first pass',timing.sync.toFixed(0)+'ms','all cells',timing.total.toFixed(0)+'ms');
assert.ok(timing.total<3000,'large table fully adapted');

// Back to light: every tag removed, original colours restored.
await setTheme('light');await page.waitForTimeout(50);
assert.equal(await tags(),0,'light mode removes every tag');
assert.equal(await bg('card'),'rgb(255, 255, 255)');
assert.equal(await fg('chip'),'rgb(22, 101, 52)');
assert.deepEqual(errors,[]);
await browser.close();server.close();
console.log('CP-CRM-DARK-X-01 adapter browser acceptance: PASS');
