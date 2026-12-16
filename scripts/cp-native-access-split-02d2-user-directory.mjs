import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {chromium} from 'playwright';

// Real mounted browser DOM and confirmation dialogs; synthetic adapter only.
// No production accounts, tokens, network calls or membership changes.
const root=process.cwd();
const workspace='11111111-1111-4111-8111-111111111111';
const adminId='22222222-2222-4222-8222-222222222222';
const targetId='33333333-3333-4333-8333-333333333333';
const rev='2026-11-30T08:00:00Z';
const nextRev='2026-11-30T08:01:00Z';
const source=await readFile(join(root,'frontend/fueltrans/app.js'),'utf8');
const imports=[...source.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/supabase-client\.js'/g)]
 .flatMap(m=>m[1].split(',').map(x=>x.trim()));
const admin={workspace_id:workspace,user_id:adminId,display_name:'QA administrator',email:'admin@example.test',role:'admin',status:'active',enabled:true,client_code:null,updated_at:rev};
const target={workspace_id:workspace,user_id:targetId,display_name:'QA employee',email:'employee@example.test',role:'viewer',status:'inactive',enabled:false,client_code:null,updated_at:rev};
const fixture={admin,target,nextRev};
const setup='const fixture='+JSON.stringify(fixture)+';let member={...fixture.target};globalThis.qa={writes:[],reads:0,fail:false,adminActive:true,current:()=>({...member})};';
const impl={
 verifiedUser:'async()=>({id:fixture.admin.user_id,email:fixture.admin.email})',
 select:'async table=>table==="fueltrans_memberships"?[fixture.admin]:[]',
 readCollection:'async table=>table==="fueltrans_memberships"?[fixture.admin,{...member}]:[]',
 readFreshFuelTransMembership:'async()=>{qa.reads++;return {...fixture.admin,enabled:qa.adminActive};}',
 updateFuelTransMembership:'async args=>{qa.writes.push(structuredClone(args));if(qa.fail||args.expectedUpdatedAt!==member.updated_at)throw Error("Membership changed or permission denied. Refresh and retry.");member={...member,...args.changes,updated_at:fixture.nextRev};return {...member};}'
};
const mockClient=setup+'\n'+[...new Set(imports)].map(name=>
 'export const '+name+'='+(impl[name]||'async()=>{throw Error("Unexpected fixture call: '+name+'")}')+';').join('\n');
const html='<!doctype html><html><head><meta charset="utf-8"></head><body><section id="fixture"></section><script type="module" src="/boot.js"></script></body></html>';
const boot='import {mountFuelTrans} from "/frontend/fueltrans/app.js";const shadow=document.querySelector("#fixture").attachShadow({mode:"open"});const root=document.createElement("div");shadow.append(root);mountFuelTrans(root,{workspaceId:'+JSON.stringify(workspace)+',route:"users",base:"#/fueltrans"});';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const errors=[];const dialogs=[];
 let decision='dismiss';
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',async dialog=>{
  dialogs.push({type:dialog.type(),message:dialog.message()});
  if(decision==='accept')await dialog.accept();else await dialog.dismiss();
 });
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  assert.equal(url.origin,'http://localhost','unexpected external request');
  let body,type='application/javascript';
  if(url.pathname==='/fixture'){body=html;type='text/html';}
  else if(url.pathname==='/boot.js')body=boot;
  else if(url.pathname==='/frontend/fueltrans/supabase-client.js')body=mockClient;
  else if(url.pathname==='/frontend/fueltrans/storage-client.js')body='export const listEvidence=async()=>[];export const signedEvidenceUrl=async()=>"";export const uploadEvidence=async()=>{throw Error("No upload")};';
  else if(url.pathname.startsWith('/frontend/')){
   body=await readFile(join(root,url.pathname.slice(1)));if(extname(url.pathname)==='.css')type='text/css';
  }else throw Error('Unexpected fixture request: '+url.pathname);
  await route.fulfill({status:200,body,contentType:type});
 });
 await page.goto('http://localhost/fixture');
 const form=page.locator('#fixture form.member-edit[data-user-id="'+targetId+'"]');
 await form.waitFor({timeout:15000});
 assert.equal(await form.evaluate(el=>typeof el.onsubmit),'function','mounted Shadow DOM submit handler');
 assert.equal(await page.locator('#fixture form.member-edit').count(),1,'self administration not editable');
 const save=form.getByRole('button',{name:'Save',exact:true});
 const status=page.locator('#fixture #feedback');
 await form.locator('[name=role]').selectOption('unioil');
 await form.locator('[name=client_code]').selectOption('UNIOIL');
 assert.equal(await form.locator('[name=status]').inputValue(),'inactive');
 assert.equal(await form.locator('[name=enabled]').isChecked(),false);
 // Cancel confirmation: no mutation and the form remains available.
 await save.click();
 await page.waitForFunction(()=>qa.reads===1);
 await save.waitFor({state:'visible'});
 await page.waitForFunction(()=>!document.querySelector('#fixture').shadowRoot.querySelector('form.member-edit button[type=submit]').disabled);
 assert.equal(dialogs.length,1);
 assert.equal(dialogs[0].type,'confirm');
 assert.match(dialogs[0].message,/QA employee/);
 assert.equal(await page.evaluate(()=>qa.writes.length),0);
 // Accept confirmation: exact target, version and state must be persisted.
 decision='accept';
 await save.click();
 await page.waitForFunction(()=>qa.writes.length===1);
 await status.waitFor({state:'visible'});
 assert.equal(await status.textContent(),'Membership change saved.');
 assert.deepEqual(await page.evaluate(()=>qa.writes[0]),{
  workspaceId:workspace,userId:targetId,expectedUpdatedAt:rev,
  changes:{role:'unioil',status:'inactive',enabled:false,client_code:'UNIOIL'}
 });
 assert.equal(await form.locator('[name=role]').inputValue(),'unioil');
 assert.equal(await form.locator('[name=client_code]').inputValue(),'UNIOIL');
 assert.equal(await form.locator('[name=enabled]').isChecked(),false);
 assert.equal(await page.evaluate(()=>qa.current().updated_at),nextRev);
 // Stale write: no false success and no automatic replay.
 await page.evaluate(()=>{qa.fail=true;});
 await form.locator('[name=role]').selectOption('aramco');
 await form.locator('[name=client_code]').selectOption('ARAMCO');
 await save.click();
 await page.waitForFunction(()=>qa.writes.length===2);
 await status.waitFor({state:'visible'});
 assert.equal(await status.textContent(),'Membership changed or permission denied. Refresh and retry.');
 assert.equal(await page.evaluate(()=>qa.current().client_code),'UNIOIL');
 // Fresh administrator authorization is checked before showing confirmation.
 await page.evaluate(()=>{qa.fail=false;qa.adminActive=false;});
 await save.click();
 await page.waitForFunction(()=>qa.reads===4);
 assert.equal(await status.textContent(),'Administrator authorization is no longer active.');
 assert.equal(await page.evaluate(()=>qa.writes.length),2);
 assert.equal(dialogs.length,3);
 assert.deepEqual(errors,[]);
 console.log('PASS mounted Shadow DOM User Directory submit, cancel, confirm, exact target/version, disabled client-role preservation, stale write, fresh admin denial');
}finally{await browser.close();}
