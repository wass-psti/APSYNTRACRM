/** CP-BOARD-FILE-VIEWER-15 in the real app: files of a Files column open in a viewer. PDF pages,
 * zoom, rotate, the Word layout, Excel sheets and pictures; comments with a point on the page;
 * versions, gallery and info; the card over a file; delete. Fixture replies only.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-file-viewer-15-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import PDFDocument from 'pdfkit';
import {strToU8,zipSync} from 'fflate';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
import {boardViewsServer} from './fixtures/board-views-server.mjs';
const shots=process.env.BOARD_PARITY_SCREENSHOT_DIR;if(shots)await mkdir(shots,{recursive:true});
const until=async(check,message,ms=15000)=>{const end=Date.now()+ms;for(;;){try{const value=await check();if(value)return value;}catch(error){if(Date.now()>end)throw error;}if(Date.now()>end)assert.fail(message);await new Promise(r=>setTimeout(r,60));}};
const browser=await launchFixtureBrowser();
const drawing=await browser.newPage({viewport:{width:900,height:600}});
await drawing.setContent('<body style="margin:0;background:linear-gradient(120deg,#0073ea,#00c875);font:700 64px sans-serif;color:#fff;display:grid;place-items:center;height:100vh">Site photo</body>');
const png=await drawing.screenshot();await drawing.close();
const makePdf=(title,pages)=>new Promise(done=>{const doc=new PDFDocument({size:'A4'}),parts=[];doc.on('data',x=>parts.push(x)).on('end',()=>done(Buffer.concat(parts)));for(let n=1;n<=pages;n++){if(n>1)doc.addPage();doc.fontSize(30).text(title);doc.moveDown().fontSize(14).text('Page '+n+' of the memorandum. To all employees: please be informed of the following holidays.');}doc.end();});
const pdf=await makePdf('MEMORANDUM',3),pdfNext=await makePdf('MEMORANDUM (revised)',2);
const zip=files=>Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([name,text])=>[name,strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+text)]))));
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',types=(part,type)=>'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="'+part+'" ContentType="'+type+'"/></Types>';
const rels=target=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="'+target+'"/></Relationships>';
const DOCX='application/vnd.openxmlformats-officedocument.wordprocessingml.document',XLSX='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const run=(text,style='')=>'<w:r><w:rPr>'+style+'</w:rPr><w:t xml:space="preserve">'+text+'</w:t></w:r>';
const docx=zip({'[Content_Types].xml':types('/word/document.xml',DOCX+'.main+xml'),'_rels/.rels':rels('word/document.xml'),
 'word/_rels/document.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Type="'+R+'/hyperlink" Target="javascript:window.__bad=1" TargetMode="External"/></Relationships>',
 'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="'+R+'"><w:body><w:p><w:pPr><w:jc w:val="center"/></w:pPr>'+run('LOAN AGREEMENT','<w:b/><w:color w:val="C00000"/><w:sz w:val="40"/>')+'</w:p><w:p>'+run('The borrower agrees to the terms below.')+'</w:p><w:p><w:hyperlink r:id="rId9">'+run('Click here')+'</w:hyperlink></w:p>'+
  '<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="8" w:color="000000"/><w:bottom w:val="single" w:sz="8" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:color="000000"/></w:tblBorders></w:tblPr><w:tr><w:tc><w:p>'+run('Amount')+'</w:p></w:tc><w:tc><w:p>'+run('50,000')+'</w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:br w:type="page"/></w:r></w:p><w:p>'+run('Second page')+'</w:p><w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>'});
const sheet=rows=>'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+rows.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((v,c)=>'<c r="'+'ABC'[c]+(r+1)+'" t="inlineStr"><is><t>'+v+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
const xlsx=zip({'[Content_Types].xml':types('/xl/workbook.xml',XLSX+'.main+xml'),'_rels/.rels':rels('xl/workbook.xml'),
 'xl/workbook.xml':'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="'+R+'"><sheets><sheet name="Costs" sheetId="1" r:id="rId1"/><sheet name="Suppliers" sheetId="2" r:id="rId2"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+R+'/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':sheet([['Item','Cost'],['Panel','12,000']]),'xl/worksheets/sheet2.xml':sheet([['Supplier'],['Fixture Solar']])});

function filesServer({role='owner',missing=false}={}){
 const views=boardViewsServer({editable:role!=='viewer'}),bytes=new Map(),s={comments:{},versions:{},notes:{},uploads:[],removed:[],posts:[],forgotten:[]};
 let app;
 const setup=value=>{
  app=value;const {id,boardId,items,columns,values,members,board,mate,actor}=app,column=id(31);s.column=column;
  members[0].role=role;board.member_role=role;if(role!=='owner')members[1].role='owner';
  columns.push({...columns[0],id:column,name:'Memo File',column_key:'memo_file',data_type:'files',config:{},system_key:null,position:9});
  const file=(n,item,name,mime,body)=>{const path=boardId+'/'+item.id+'/file-'+column+'-'+id(400+n);bytes.set(path,body);return {id:id(400+n),path,name,size:body.length,mime,uploaded_at:'2026-12-02T03:00:00+00:00',uploaded_by:n%2?mate:actor};};
  s.first=[file(1,items[0],'December holidays.pdf','application/pdf',pdf),file(2,items[0],'LOAN-AGREEMENT.docx',DOCX,docx),file(3,items[0],'costs.xlsx',XLSX,xlsx),file(4,items[0],'site-photo.png','image/png',png)];
  values.push({item_id:items[0].id,column_id:column,value:s.first},{item_id:items[1].id,column_id:column,value:[file(5,items[1],'archive.zip','application/zip',Buffer.from('PK'))]});
 };
 const cell=item=>app.values.find(v=>v.item_id===item&&v.column_id===s.column),lineage=id=>Object.values(s.versions).find(list=>list.some(v=>v.id===id));
 const threads=(item,file)=>({boardId:app.boardId,itemId:item,fileId:file,actorId:app.actor,canComment:role!=='viewer',richEnabled:true,videoAnnotations:true,pdfAnnotations:true,comments:s.comments[file]||[]});
 const reply=async call=>{
  const {rpc,args,url,request}=call,p=decodeURIComponent(url.pathname);
  if(p.startsWith('/storage/v1/object/')){
   const path=p.split('work-board-files/')[1],method=request?.method?.()||'GET';
   if(method==='POST'&&path){bytes.set(path,request.postDataBuffer()||Buffer.alloc(0));s.uploads.push(path);return {body:{Key:path}};}
   if(method==='DELETE'){const list=JSON.parse(request.postData()).prefixes;s.removed.push(...list);return {body:[]};}
   const known=bytes.get(path);return known?{bytes:known}:{status:404,body:{message:'missing'}};
  }
  if(missing&&/column_file/.test(rpc||''))return {status:404,body:{code:'PGRST202',message:'Could not find the function'}};
  if(rpc==='work_board_access')return {body:role==='owner'||args.p_required==='view'||role==='editor'&&args.p_required==='edit'};
  if(rpc==='wm_board_column_files_read_v1')return {body:{contract:'wm-board-column-files-v1',boardId:app.boardId,itemId:args.p_item_id,canEdit:role!=='viewer',people:[{id:app.actor,name:'Fixture Owner',avatarPath:null},{id:app.mate,name:'Ann Cruz',avatarPath:null}],
   files:(cell(args.p_item_id)?.value||[]).map(f=>{const list=lineage(f.id)||[],at=list.findIndex(v=>v.id===f.id),row=(v,n)=>({id:v.id,path:v.path,name:v.name,size:v.size,mime:v.mime,uploadedAt:v.uploaded_at,uploadedBy:v.uploaded_by,version:n,comments:(s.comments[v.id]||[]).filter(c=>!c.parentId).length});
    return {...row(f,at<0?1:at+1),columnId:s.column,columnName:'Memo File',description:s.notes[list[0]?.id||f.id]||'',versions:list.slice(0,Math.max(0,at)).map((v,n)=>row(v,n+1)).reverse()};})}};
  if(rpc==='wm_board_column_file_version_add_v1'){const c=cell(args.p_item_id),at=c.value.findIndex(f=>f.id===args.p_file_id),next={...args.p_file,uploaded_at:app.stamp(),uploaded_by:app.actor};
   const list=lineage(args.p_file_id)||(s.versions[args.p_file_id]=[c.value[at]]);list.push(next);c.value=c.value.map((f,n)=>n===at?next:f);return {body:{fileId:next.id,value:c.value}};}
  if(rpc==='wm_board_column_file_note_set_v1'){s.notes[lineage(args.p_file_id)?.[0].id||args.p_file_id]=args.p_description;return {body:{fileId:args.p_file_id,description:args.p_description}};}
  if(rpc==='wm_board_column_file_forget_v1'){s.forgotten.push(args.p_file_id);return {body:{fileId:args.p_file_id,removed:true,paths:(lineage(args.p_file_id)||[]).map(v=>v.path)}};}
  if(rpc==='wm_board_file_comments_read_v2')return {body:threads(args.p_item_id,args.p_file_id)};
  if(rpc==='wm_board_file_comment_mutate_v2'){
   const list=s.comments[args.p_file_id]??=[],d=args.p_data;s.posts.push([args.p_action,d]);
   const base={id:args.p_request_id,authorId:app.actor,authorName:'Fixture Owner',body:d.body,x:null,y:null,pin:null,resolved:false,revision:1,createdAt:app.stamp(),likes:0,liked:false,updateId:String(900+list.length),richContent:d.richContent??null,mentions:[],attachments:[]};
   if(args.p_action==='post')list.push({...base,parentId:null,updatedAt:app.stamp(),x:d.x,y:d.y,pin:d.x===null?null:list.filter(c=>c.pin).length+1,...(d.pageNumber?{pageNumber:d.pageNumber}:{})});
   if(args.p_action==='reply')list.push({...base,parentId:d.id,updateId:list.find(c=>c.id===d.id).updateId});
   if(args.p_action==='like')Object.assign(list.find(c=>c.id===d.id),{liked:d.desired,likes:d.desired?1:0});
   if(args.p_action==='resolve')list.find(c=>c.id===d.id).resolved=d.desired;
   if(args.p_action==='edit')Object.assign(list.find(c=>c.id===d.id),{body:d.body,richContent:d.richContent,revision:2});
   if(args.p_action==='delete')s.comments[args.p_file_id]=list.filter(c=>c.id!==d.id&&c.parentId!==d.id);
   return {body:threads(args.p_item_id,args.p_file_id)};
  }
  return views.reply(call);
 };
 return {s,setup,reply};
}
async function start(options={},open={}){
 const server=filesServer(options),app=await openBoardApp(browser,{width:1600,height:900,setup:server.setup,rpcReply:server.reply,...open}),{page}=app;
 await page.locator('.mb147-file-chip').first().waitFor({timeout:30000});
 const viewer=page.locator('.board-updates-drawer.fv'),row=page.locator('tr[data-bulk-row="'+app.items[0].id+'"]');
 return {...server,app,page,viewer,chip:n=>row.locator('.mb147-file-chip').nth(n),row,scroll:viewer.locator('.fv-scroll'),shot:name=>shots?page.screenshot({path:shots+'/files-'+name+'.png'}):null,
  title:()=>viewer.locator('#board-updates-title').textContent(),panel:name=>viewer.getByRole('navigation',{name:'File panels'}).getByRole('button',{name:new RegExp('^'+name)}).click(),
  finish:async()=>{assert.deepEqual(app.errors,[]);await app.close();}};
}
const inked=canvas=>canvas.evaluate(c=>c.width>300&&[...c.getContext('2d').getImageData(0,0,c.width,Math.min(c.height,400)).data].some((v,i)=>i%4===0&&v<110));
try{
 for(const theme of ['light','dark']){
  const {s,app,page,viewer,chip,row,scroll,shot,title,panel,finish}=await start({},{theme});
  // The card over a file, then the viewer.
  await chip(0).hover();const card=page.locator('.fv-card');await card.waitFor();await until(()=>card.locator('canvas').evaluate(c=>!c.hidden&&c.width>100),'the first page in the card');const under=await chip(0).boundingBox(),over=await page.locator('.fv-card-host').boundingBox();assert.ok(Math.abs(under.x+under.width/2-over.x-over.width/2)<2&&over.y-under.y<60&&over.height<=206,JSON.stringify([under,over]));await shot('card-'+theme);
  await card.getByRole('button',{name:'Open December holidays.pdf'}).click();await viewer.locator('.fv-toolbar').waitFor();assert.equal(await card.count(),0);
  await until(()=>inked(viewer.locator('.fv-sheet canvas').first()),'the first page');assert.match(await viewer.locator('.fv-header p').textContent(),/Fixture board.*Item 1.*Memo File column/);await shot('pdf-'+theme);
  await viewer.locator('.fv-page').getByText('1 / 3').waitFor();const width=()=>viewer.locator('.fv-sheet').first().evaluate(el=>Math.round(el.getBoundingClientRect().width)),before=await width();
  await viewer.getByRole('button',{name:'Zoom out'}).click();await until(async()=>Math.abs(await width()-before*.75)<3,'75%');await viewer.getByRole('button',{name:'Zoom',exact:true}).click();await viewer.getByRole('menuitemradio',{name:'150%'}).click();await until(async()=>Math.abs(await width()-before*1.5)<3,'150%');
  await viewer.getByRole('button',{name:'Zoom',exact:true}).click();await viewer.getByRole('menuitemradio',{name:'100%'}).click();
  await viewer.getByRole('button',{name:'Next page'}).click();await viewer.locator('.fv-page').getByText('2 / 3').waitFor();await viewer.getByRole('button',{name:'Previous page'}).click();await viewer.locator('.fv-page').getByText('1 / 3').waitFor();
  await viewer.getByRole('button',{name:'Show the whole page'}).click();await until(()=>viewer.locator('.fv-sheet').first().evaluate((el)=>el.getBoundingClientRect().height<=el.closest('.fv-scroll').clientHeight),'one whole page');await viewer.getByRole('button',{name:'Fit the width'}).click();
  await viewer.getByRole('button',{name:'Rotate'}).click();await until(()=>viewer.locator('.fv-sheet').first().evaluate(el=>el.getBoundingClientRect().width>el.getBoundingClientRect().height),'sideways');assert.equal(await viewer.getByRole('button',{name:'Comment',exact:true}).isDisabled(),true);await shot('rotated-'+theme);
  for(let n=0;n<3;n++)await viewer.getByRole('button',{name:'Rotate'}).click();
  // A comment with a point on the page.
  await viewer.getByRole('button',{name:'Comment',exact:true}).click();await viewer.getByText('Select the place you want to comment on').waitFor();await viewer.locator('.fv-sheet-inner').first().click({position:{x:200,y:150}});
  const editor=viewer.locator('.fv-panel .tiptap');await editor.waitFor();await viewer.getByText('On page 1').waitFor();await editor.pressSequentially('Check the date ');await shot('composer-'+theme);await viewer.getByRole('button',{name:'Update',exact:true}).click();
  await viewer.locator('.fv-thread').getByText('Check the date').waitFor();const [kind,sent]=s.posts[0];assert.equal(kind,'post');assert.equal(sent.pageNumber,1);assert.ok(sent.x>0&&sent.x<.5&&sent.y>0&&sent.y<.3,JSON.stringify([sent.x,sent.y]));
  const pin=viewer.locator('.fv-sheet .fv-pin');await pin.waitFor();await viewer.getByRole('button',{name:'Hide comments on the file'}).click();assert.equal(await pin.count(),0);await viewer.getByRole('button',{name:'Show comments on the file'}).click();await pin.click();await viewer.locator('.fv-thread.is-active').waitFor();
  await viewer.locator('.fv-thread').getByRole('button',{name:'Reply'}).click();const answer=viewer.locator('.fv-thread .tiptap');await answer.waitFor();await answer.pressSequentially('Done');await viewer.locator('.fv-thread form').getByRole('button',{name:'Reply',exact:true}).click();await viewer.locator('.fv-comment.is-reply').getByText('Done').waitFor();
  await viewer.locator('.fv-comment').first().getByRole('button',{name:'Like'}).click();await until(async()=>s.posts.at(-1)[0]==='like','liked');await viewer.getByRole('button',{name:'Resolve'}).click();await viewer.getByRole('button',{name:'Resolved'}).waitFor();await shot('comments-'+theme);
  // Versions.
  await panel('Versions');await viewer.getByLabel('Choose a new version').setInputFiles({name:'December holidays v2.pdf',mimeType:'application/pdf',buffer:pdfNext});
  await until(async()=>await title()==='December holidays v2.pdf','the new version is open').catch(async error=>{console.log(await title(),await viewer.locator('.fv-panel').innerText(),s.uploads,JSON.stringify(s.versions).slice(0,300),app.errors);throw error;});await viewer.locator('.fv-page').getByText('1 / 2').waitFor();await viewer.getByText('Earlier versions').waitFor();assert.deepEqual(await viewer.locator('.fv-badge').allTextContents(),['V2','V1']);await shot('versions-'+theme);
  await viewer.getByRole('button',{name:/Open version 1/}).click();await viewer.getByText('You are viewing version 1.').waitFor();await viewer.locator('.fv-page').getByText('1 / 3').waitFor();await panel('Comments');await viewer.locator('.fv-thread').getByText('Check the date').waitFor();
  assert.equal(await viewer.getByRole('button',{name:'Delete file'}).count(),0);await viewer.getByRole('button',{name:'Go to the current version'}).click();await viewer.getByText('No comments yet on this file').waitFor();
  // Info: a description is kept with every version.
  await panel('Info');const note=viewer.getByLabel('File description');await note.fill('Holiday memo');await note.press('Enter');await page.getByText('Description saved').waitFor();await viewer.locator('.fv-info').getByText('Fixture Owner').waitFor();await shot('info-'+theme);
  // Gallery and the other kinds of file.
  await panel('Gallery');await viewer.getByText('Showing 4 out of 4 files').waitFor();await viewer.locator('.fv-gallery li').last().scrollIntoViewIfNeeded();await until(()=>viewer.locator('.fv-gallery img').evaluate(img=>img.naturalWidth===900),'the picture in the gallery');await shot('gallery-'+theme);
  await viewer.getByLabel('Search for files').fill('loan');await viewer.getByText('Showing 1 out of 4 files').waitFor();await viewer.getByRole('button',{name:'Open LOAN-AGREEMENT.docx'}).click();
  const word=viewer.locator('.fv-word>div[data-ready]');await word.waitFor();
  const look=await word.evaluate(el=>{const r=el.shadowRoot,run=[...r.querySelectorAll('span')].find(x=>x.textContent==='LOAN AGREEMENT'),css=getComputedStyle(run);return {weight:css.fontWeight,color:css.color,size:parseFloat(css.fontSize),pages:r.querySelectorAll('section').length,links:[...r.querySelectorAll('a')].map(a=>a.getAttribute('href')),table:!!r.querySelector('table')};});
  assert.deepEqual({...look,size:Math.round(look.size)},{weight:'700',color:'rgb(192, 0, 0)',size:27,pages:2,links:[null],table:true});await viewer.locator('.fv-page').getByText('1 / 2').waitFor();await panel('Gallery');await shot('word-'+theme);
  await page.keyboard.press('ArrowRight');await until(async()=>await title()==='costs.xlsx','the next file');await viewer.getByRole('button',{name:'Suppliers'}).click();await viewer.getByText('Fixture Solar').waitFor();
  await viewer.getByRole('button',{name:'Next file'}).click();await until(()=>viewer.locator('.fv-picture img').evaluate(img=>img.naturalWidth===900&&img.getBoundingClientRect().height>200),'the picture');assert.equal(await viewer.getByRole('button',{name:'Next file'}).isDisabled(),true);await shot('picture-'+theme);
  const saved=page.waitForEvent('download');await viewer.getByRole('button',{name:'More downloads'}).click();await viewer.getByRole('menuitem',{name:'Download all as zip (4 files)'}).click();assert.equal((await saved).suggestedFilename(),'Item 1.zip');
  await page.evaluate(()=>{window.__printed=0;const real=document.createElement.bind(document);document.createElement=(name,...rest)=>{const node=real(name,...rest);if(name==='iframe')queueMicrotask(()=>{if(node.contentWindow)node.contentWindow.print=()=>{window.__printed=node.contentDocument.images.length;};});return node;};});
  await viewer.getByRole('button',{name:'Print'}).click();await until(()=>page.evaluate(()=>window.__printed===1),'printed the picture');
  // Delete: the cell, every stored version and the comments.
  for(let n=0;n<3;n++)await viewer.getByRole('button',{name:'Previous file'}).click();await until(async()=>await title()==='December holidays v2.pdf','back to the first');
  await viewer.getByRole('button',{name:'Delete file'}).click();await viewer.getByText(/and its 1 earlier version/).waitFor();await viewer.getByRole('button',{name:'Delete',exact:true}).click();await until(async()=>await title()==='LOAN-AGREEMENT.docx','the next file after deleting');
  await until(()=>s.removed.length===2,'both versions were removed');await page.keyboard.press('Escape');await viewer.waitFor({state:'detached'});await until(async()=>await row.locator('.mb147-file-chip').count()===3,'three files left in the cell');
  assert.equal(await page.evaluate(()=>window.__bad),undefined);assert.ok(app);await finish();
 }
 { // The cell itself still adds files; the list in it opens the viewer. Files that cannot be shown say so.
  const {page,viewer,row,app,shot,finish}=await start();
  await row.locator('.board-full-files-trigger').click({position:{x:6,y:12}});await page.locator('.mb147-files-popup').waitFor();await shot('cell-list');await page.locator('.mb147-files-popup').getByRole('button',{name:/LOAN-AGREEMENT/}).first().click();await viewer.locator('.fv-word>div[data-ready]').waitFor();assert.equal(await page.locator('.mb147-files-popup').count(),0);await page.keyboard.press('Escape');await viewer.waitFor({state:'detached'});
  await page.locator('tr[data-bulk-row="'+app.items[1].id+'"] .mb147-file-chip').click();await viewer.getByText("This type of file can't be shown here").waitFor();await finish();
 }
 { // People who can only look: everything opens, nothing changes.
  const {viewer,chip,panel,finish}=await start({role:'viewer'});
  await chip(0).click();await viewer.locator('.fv-page').getByText('1 / 3').waitFor();assert.equal(await viewer.getByRole('button',{name:'Delete file'}).count(),0);await panel('Versions');await viewer.getByText('Current').waitFor();assert.equal(await viewer.getByRole('button',{name:'Upload version'}).count(),0);
  await panel('Comments');await viewer.getByText('No comments yet on this file').waitFor();assert.equal(await viewer.locator('.fv-composer').count(),0);await finish();
 }
 { // Before the database update the files still open.
  const {viewer,chip,panel,finish}=await start({missing:true});
  await chip(1).click();await viewer.locator('.fv-word>div[data-ready]').waitFor();await panel('Comments');await viewer.getByText(/needs a database update first/).waitFor();await panel('Gallery');await viewer.getByText('Showing 4 out of 4 files').waitFor();await finish();
 }
 for(const width of [390,768]){
  const {page,viewer,chip,panel,shot,finish}=await start({},{width,height:844});
  await chip(0).click();await until(()=>inked(viewer.locator('.fv-sheet canvas').first()),'the page');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot('phone-'+width);
  await panel('Comments');await viewer.getByText('No comments yet on this file').waitFor();await shot('phone-comments-'+width);await finish();
 }
 console.log('CP_BOARD_FILE_VIEWER_15: PASS');
}finally{await browser.close();}
