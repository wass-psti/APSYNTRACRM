import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const root=resolve('.');
const harness=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/frontend/board-invite.css"><button id="entry">Invite</button><script type="module">
import {openBoardInviteDialog} from '/frontend/board/collaboration/invite.js';
import {verifyBulkInvitePreview} from '/frontend/board/collaboration/bulk-invite.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scope={actorId:id(1),workspaceId:id(10),boardId:id(11)};
const rows=[{userId:id(1),department:'Finance',state:'existing'},{userId:id(2),department:'Finance',state:'eligible'},{userId:id(3),department:'HR',state:'eligible'},{userId:id(4),department:null,state:'eligible'},{userId:id(5),department:'Finance',state:'protected'}];
let people={status:'SIGNED_MEMBERSHIP',people:[{id:id(1),name:'Admin',role:'owner'}]};
const directory={status:'VERIFIED_SIGNED_CANDIDATES',members:[{id:id(1),name:'Admin',email:'test@example.invalid',boardRole:'owner'}]};
window.commits=[];window.reads=0;
document.querySelector('#entry').onclick=()=>openBoardInviteDialog({
 manage:true,accessEnabled:true,bulkInviteEnabled:true,workspaceName:'Work Management',people,peopleDirectory:directory,currentUserId:id(1),
 onBulkInvitePreview:async()=>{window.reads++;return verifyBulkInvitePreview({contract:'wm-board-bulk-invite-preview-v1',...scope,rows},scope);},
 onBulkInviteCommit:async selection=>{window.commits.push(selection);for(const row of rows)if(selection.users.includes(row.userId))row.state='existing';people={...people,people:[...people.people,...selection.users.map(userId=>({id:userId,name:'Test member',role:'viewer'}))]};return {addedCount:selection.users.length,existingCount:selection.existingCount,protectedCount:selection.protectedCount};},
 onRefreshDirectory:async()=>directory,onRefreshMembers:async()=>people
});
</script>`;
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.setHeader('content-type','text/html');return res.end(harness);}
  const file=resolve(root,'.'+path);
  if(!file.startsWith(root+'/frontend/')){res.writeHead(404);return res.end();}
  res.setHeader('content-type',extname(file)==='.css'?'text/css':'text/javascript');res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
  await page.locator('#entry').click();
  await page.getByRole('tab',{name:'Teams'}).click();
  await page.getByText('All Members in Work Management Workspace',{exact:true}).waitFor();
  await page.locator('[data-aps-bulk-department="Finance"]').check();
  assert.match(await page.locator('.aps-bulk-invite-summary').innerText(),/1 new person to invite/);
  await page.locator('[data-aps-bulk-department="HR"]').check();
  assert.match(await page.locator('.aps-bulk-invite-summary').innerText(),/2 new people to invite/);
  await page.locator('[data-aps-bulk-all]').check();
  assert.match(await page.locator('.aps-bulk-invite-summary').innerText(),/3 new people to invite/);
  assert.equal(await page.evaluate(()=>window.commits.length),0);
  assert.equal(await page.evaluate(()=>window.reads),1);
  const rect=await page.locator('.aps-invite-dialog').boundingBox();
  assert.ok(rect.x>=0&&rect.x+rect.width<=width+1);
  await page.locator('[data-aps-bulk-submit]').click();
  await page.getByText('3 people can now view this board. 1 already invited; 1 protected/self skipped.',{exact:true}).waitFor();
  const commits=await page.evaluate(()=>window.commits);
  assert.equal(commits.length,1);assert.equal(commits[0].users.length,3);
  assert.equal(commits[0].all,true);assert.equal(await page.evaluate(()=>window.reads),2);assert.equal(errors.length,0);
  console.log('BOARD_BULK_INVITE_BROWSER_PASS',width,theme);
  await page.close();
 }
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
