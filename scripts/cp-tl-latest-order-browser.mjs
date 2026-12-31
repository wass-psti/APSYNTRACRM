/** CP-TL-LATEST-ORDER-01: real All Documents markup in desktop/mobile Chromium. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {renderTradeLinkDocumentRepository,initialTradeLinkDraftView,initialTradeLinkDraftListFilters} from '../frontend/tradelink-draft-workspace.js';
import {TRADELINK_BOARD_ID} from '../frontend/tradelink-board-items.js';
const workspaceId='00000000-0000-4000-8000-000000000001';
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspaceId,name:'TradeLink',status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},groups:[],items:[],columns:[]};
const row=(i,createdAt,updatedAt,revision)=>({documentId:'bbbbbbbb-bbbb-4bbb-8bbb-'+String(i).padStart(12,'0'),boardItemId:'cccccccc-cccc-4ccc-8ccc-'+String(i).padStart(12,'0'),documentNumber:'Q-DISPOSABLE-'+i,clientName:'Example',documentType:'quotation',revision,workflowState:'draft',archived:false,hidden:false,createdAt,updatedAt});
const recent=row(2,'2026-12-20T00:00:00Z','2026-12-20T00:00:00Z',1);
const revised=row(1,'2026-11-01T00:00:00Z','2026-12-29T23:30:00-02:00',2);
const filters=initialTradeLinkDraftListFilters();
const view={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',sharedVisibility:true,rows:[revised,recent],listFilters:filters,listPage:{server:true,appliedFilters:filters,pageIndex:0,history:[],totalCount:2,hasMore:false,limit:50,cursor:null,nextCursor:null}};
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage();
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:900});
  await page.setContent(renderTradeLinkDocumentRepository({detail,workspaceId,view,canManage:true}));
  const first=page.locator('[data-tradelink-domain-record]').first();
  assert.equal(await first.getAttribute('data-document-id'),revised.documentId);
  assert.equal(await first.locator('.tl-ref-row-number').textContent(),'1');
  assert.equal(await first.locator('.tl-ref-updated-at time').getAttribute('datetime'),revised.updatedAt);
  assert.equal(await first.locator('.tl-ref-updated-at time').textContent(),'Dec 30, 2026');
  assert.equal(await first.locator('.tl-ref-created-at time').textContent(),'Nov 01, 2026');
  assert.equal(await page.locator('select[name=sortBy]').inputValue(),'updatedAt');
  assert.equal(await page.locator('[data-tradelink-domain-record]').count(),2);
 }
 console.log('PASS: desktop/mobile revised document No.1; exact UTC update and unchanged creation date');
}finally{await browser.close();}
