import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const base='http://localhost/APSYNTRACRM/';
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
try {
 for(const width of [1440,390]) for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800}});
  try{
   await page.route('**/*',async route=>{
    const url=route.request().url();
    if(!url.startsWith(base))return route.abort();
    if(url===base)return route.fulfill({contentType:'text/html',body:`<!doctype html>
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="frontend/board/presentation/essential-monday.css">
      <button id="cell" style="margin:80px">Dropdown</button>
      <script type="module">
       import {openDropdownPicker} from './frontend/board/presentation/essential-pickers.js';
       let config={options:['Option 1','Option 2']},value=null;
       window.calls=[];
       const cell=document.querySelector('#cell');
       cell.onclick=()=>openDropdownPicker(cell,{column:{config},value,canManage:true,
        onChoose(next){window.calls.push(['choose',next]);value=next},
        onApply(next){window.calls.push(['config',next]);config=next}});
       window.ready=true;
      </script>`});
    const path=new URL(url).pathname.slice('/APSYNTRACRM/'.length);
    if(!/^frontend\/[a-zA-Z0-9/._-]+$/.test(path)||path.split('/').includes('..'))return route.abort();
    const bytes=await readFile(path).catch(()=>null);
    return bytes?route.fulfill({body:bytes,contentType:path.endsWith('.css')?'text/css':'text/javascript'}):route.fulfill({status:404});
   });
   await page.goto(base);
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.waitForFunction(()=>window.ready===true);
   await page.getByRole('button',{name:'Dropdown',exact:true}).click();
   await page.getByRole('option',{name:'Option 2',exact:true}).click();
   await page.getByRole('button',{name:'Edit labels',exact:true}).click();
   await page.getByRole('button',{name:'New label',exact:true}).click();
   await page.getByRole('textbox',{name:'Label name'}).last().fill('test 1');
   await page.getByRole('button',{name:'New label',exact:true}).click();
   await page.getByRole('textbox',{name:'Label name'}).last().fill('test 2');
   await page.getByRole('button',{name:'Apply',exact:true}).click();
   await page.getByRole('button',{name:'Dropdown',exact:true}).click();
   await page.getByRole('option',{name:'test 1',exact:true}).click();
   const calls=await page.evaluate(()=>window.calls);
   assert.deepEqual(calls.map(c=>c[0]),['choose','config','choose']);
   assert.deepEqual(calls[0][1],['dd_local_1']);
   assert.deepEqual(calls[1][1].options.map(o=>o.label),['Option 1','Option 2','test 1','test 2']);
   assert.deepEqual(calls[1][1].options.slice(0,2).map(o=>o.id),['dd_local_0','dd_local_1']);
   assert.deepEqual(calls[2][1],['dd_local_1',calls[1][1].options[2].id]);
   console.log('BOARD_DROPDOWN_LEGACY_BROWSER_PASS',width,theme);
  }finally{await page.close();}
 }
}finally{await browser.close();}
