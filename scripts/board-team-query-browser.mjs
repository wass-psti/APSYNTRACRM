/** Browser fixture for loaded-board field search, sort and grouping. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
const base='http://localhost/APSYNTRACRM/';
try{
 for(const width of [1440,390,320]){
  const page=await browser.newPage({viewport:{width,height:780}});
  await page.route('**/*',async route=>{
   const url=route.request().url();
   if(url===base)return route.fulfill({contentType:'text/html',
    headers:{'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'none'"},
    body:'<meta name="viewport" content="width=device-width,initial-scale=1"><body>'+
     '<label>Search loaded items<input id="q"></label>'+
     '<label>Search in<select id="f"><option value="">All visible fields</option><option value="record">Name</option><option value="col:cost">Cost</option></select></label>'+
     '<label>Sort by<select id="s"><option value="">Board order</option><option value="col:cost">Cost low to high</option></select></label>'+
     '<label>Group by<select id="g"><option value="">Saved groups</option><option value="status">Status</option></select></label>'+
     '<main id="results"></main></body>'});
   if(!url.startsWith(base))return route.abort();
   const name=new URL(url).pathname.slice('/APSYNTRACRM/'.length);
   if(!/^frontend\/[a-z0-9/._-]+\.js$/i.test(name))return route.abort();
   try{return route.fulfill({body:await readFile(name),contentType:'text/javascript'});}
   catch{return route.fulfill({status:404});}
  });
  await page.goto(base);
  await page.evaluate(async()=>{
   const {boardTable}=await import('./frontend/board/presentation/presentation.js');
   const {teamBoardQueryFields,createTeamBoardQuery}=await import('./frontend/board/presentation/team-board-query.js');
   const columns=[{key:'record',title:'Name'},{key:'status',title:'Status'},{key:'col:cost',title:'Cost'}];
   const board={
    columns:[{id:'cost',data_type:'number'},{id:'private',data_type:'text'}],
    items:[{id:'a',title:'Alpha',status:'Open'},{id:'b',title:'Bravo',status:'Done'},{id:'c',title:'Charlie',status:'Open'}],
    values:[{item_id:'a',column_id:'cost',value:10},{item_id:'b',column_id:'cost',value:2},{item_id:'a',column_id:'private',value:'internal-only'}]
   };
   const model=createTeamBoardQuery(board,teamBoardQueryFields(board,columns,{}));
   const $=id=>document.getElementById(id);
   function render(){
    let rows=model.filter(board.items,$('f').value,$('q').value);
    rows=model.sort(rows,$('s').value,'asc');
    const groups=model.group(rows,$('g').value)||[{id:'saved',title:'Saved groups',rows}];
    $('results').innerHTML=groups.map(group=>'<section aria-label="'+group.title+'"><h2>'+group.title+'</h2>'+
     boardTable({columns,rows:group.rows.map(row=>({itemId:row.id,cells:{record:row.title,status:row.status}})),
      groupId:group.id,virtualize:false,teamDesign:true})+'</section>').join('');
   }
   for(const id of ['q','f','s','g'])$(id).addEventListener(id==='q'?'input':'change',render);
   render();
  });
  const results=page.locator('#results');
  await page.getByLabel('Search loaded items').fill('10');
  assert.equal(await results.getByText('Alpha').count(),1);
  assert.equal(await results.getByText('Bravo').count(),0);
  await page.getByLabel('Search in').selectOption('record');
  assert.equal(await results.getByText('Alpha').count(),0);
  await page.getByLabel('Search in').selectOption('col:cost');
  assert.equal(await results.getByText('Alpha').count(),1);
  await page.getByLabel('Search loaded items').fill('internal-only');
  await page.getByLabel('Search in').selectOption('');
  assert.equal(await results.getByText('Alpha').count(),0);
  await page.getByLabel('Search loaded items').fill('');
  await page.getByLabel('Sort by').selectOption('col:cost');
  assert.deepEqual(await results.locator('tbody tr td:first-child').allTextContents(),['Bravo','Alpha','Charlie']);
  await page.getByLabel('Group by').selectOption('status');
  assert.deepEqual(await results.getByRole('heading').allTextContents(),['Done','Open']);
  assert.equal(await results.getByRole('region',{name:'Done',exact:true}).getByText('Bravo').count(),1);
  await page.getByLabel('Search loaded items').fill(' 10 ');
  assert.deepEqual(await results.getByRole('heading').allTextContents(),['Open']);
  assert.equal(await results.locator('tbody tr').count(),1);
  await page.getByLabel('Search loaded items').fill('not found');
  assert.equal(await results.getByRole('heading').count(),0);
  await page.getByLabel('Search loaded items').fill('');
  assert.deepEqual(await results.getByRole('heading').allTextContents(),['Done','Open']);
  await page.getByLabel('Group by').selectOption('');
  assert.deepEqual(await results.getByRole('heading').allTextContents(),['Saved groups']);
  console.log('PASS '+width+'px: visible-field search, numeric sort and temporary grouping');
  await page.close();
 }
}finally{await browser.close();}
