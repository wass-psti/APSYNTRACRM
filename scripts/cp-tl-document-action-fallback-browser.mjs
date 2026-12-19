import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {renderTradeLinkApplication} from '../frontend/tradelink-application.js';
import {initialTradeLinkDraftView} from '../frontend/tradelink-draft-workspace.js';
import {TRADELINK_BOARD_ID} from '../frontend/tradelink-board-items.js';
const base='http://localhost/APSYNTRACRM/';
const workspaceId='00000000-0000-4000-8000-000000000001';
const documentId='11111111-1111-4111-8111-111111111111';
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspaceId,name:'TradeLink',status:'active',
 description:'[APSYNTRA:MODULE:tradelink:v1]'},groups:[],items:[],columns:[]};
const draftView={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',sharedVisibility:true,
 rows:[{documentId,boardItemId:'22222222-2222-4222-8222-222222222222',documentNumber:'Q-FIXTURE',
 clientName:'Synthetic client',documentType:'quotation',workflowState:'approved',revision:1,
 archived:false,hidden:false,createdAt:'2026-12-15T00:00:00Z',updatedAt:'2026-12-16T00:00:00Z'}]};
const markup=renderTradeLinkApplication({detail,workspaceId,section:'documents',draftView,canManage:false});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const failure of ['missing API','rejected API','unplaceable','replaced menu']){
  const page=await browser.newPage({viewport:{width:390,height:750},hasTouch:true});
  await page.route('**/*',async route=>{
   const url=route.request().url();
   if(url===base)return route.fulfill({contentType:'text/html',
    headers:{'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'none'"},
    body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+
     '<link rel="stylesheet" href="frontend/apsyntra-styles.bundle.css">'+
     '<main id="app"><div class="aps-app-reference"><div class="main-content">'+markup+'</div></div></main>'});
   if(!url.startsWith(base))return route.abort();
   const name=new URL(url).pathname.slice('/APSYNTRACRM/'.length);
   if(!/^frontend\/[a-z0-9/._-]+\.(css|js)$/i.test(name))return route.abort();
   try{return await route.fulfill({body:await readFile(name),contentType:name.endsWith('.css')?'text/css':'text/javascript'});}
   catch{return route.fulfill({status:404});}
  });
  await page.goto(base);
  await page.evaluate(async failure=>{
   if(failure==='missing API')Object.defineProperty(HTMLElement.prototype,'showPopover',{value:undefined});
   if(failure==='rejected API')Object.defineProperty(HTMLElement.prototype,'showPopover',{value(){throw new DOMException('Unavailable','NotSupportedError');}});
   const {startForegroundDropdownExperience}=await import('./frontend/dropdown-experience.js');
   startForegroundDropdownExperience(document.body);
   if(failure==='unplaceable'){
    // Simulate a severely shortened visual viewport while the triggering button remains actionable.
    const anchor=document.querySelector('.tl-ref-row-action-trigger');
    const real=anchor.getBoundingClientRect.bind(anchor);
    Object.defineProperty(window,'visualViewport',{value:{width:390,height:75,offsetLeft:0,
     get offsetTop(){return real().top-20;}}});
   }
   if(failure==='replaced menu'){
    const menu=document.querySelector('[data-tradelink-action-menu]');
    menu.replaceWith(menu.cloneNode(true));
   }
  },failure);
  const button=page.getByRole('button',{name:'Actions for Q-FIXTURE'});
  await button.tap({timeout:2500});
  const menu=page.locator('[data-tradelink-action-menu]');
  const opened=await menu.getByRole('button',{name:'Print PDF'}).isVisible()&&await button.getAttribute('aria-expanded')==='true';
  assert.equal(opened,true,failure);
  assert.equal(await menu.getByRole('button',{name:'Print PDF'}).getAttribute('data-id'),documentId);
  assert.equal(await menu.getByRole('button',{name:'Repeat This Document'}).count(),0);
  if(failure!=='replaced menu'){
   assert.equal(await page.getByRole('dialog',{name:'Actions for Q-FIXTURE'}).count(),1);
   const close=menu.getByRole('button',{name:'Close actions'});
   assert.equal(await close.isVisible(),true);
   await close.tap();
   assert.equal(await menu.isVisible(),false);
   await button.tap();
  }
  await page.keyboard.press('Escape');
  assert.equal(await button.getAttribute('aria-expanded'),'false',failure);
  assert.equal(await menu.isVisible(),false,failure);
  assert.equal(await button.evaluate(node=>node===document.activeElement),true,failure);
  console.log('PASS '+failure+': same record, scoped actions, visible menu and focus restoration');
  await page.close();
 }
}finally{await browser.close();}
