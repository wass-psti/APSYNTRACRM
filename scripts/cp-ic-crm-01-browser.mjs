/** Browser acceptance for the actual INTRACOM modules using a synthetic signed host. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createServer as createViteServer} from 'vite';
import {chromium} from 'playwright';
const html=`<!doctype html><html lang="en" data-aps-monday-theme="light"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"><title>INTRACOM isolated acceptance</title></head>
<body><main id="app"><nav aria-label="Workspace applications"></nav><div id="intracom-native-host"></div></main>
<script type="module">
import {createIntracomHostSync} from '/frontend/intracom-host.js';
import {workspaceApplicationsForNavigation,workspaceApplicationRouteAccess} from '/frontend/workspace-application-routing.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '/frontend/workspace-identity.js';
import {sidebarActiveRoute} from '/frontend/sidebar-active-route.js';
const auth={isSignedIn:true,userId:'synthetic-session'};
const sync=createIntracomHostSync({native:false});
const container=document.querySelector('#intracom-native-host');
const apps=workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,[]);
for(const app of apps.filter(a=>a.id==='intracom')){
  const link=document.createElement('a');link.href=app.href;link.textContent=app.label;
  document.querySelector('nav').append(link);
}
window.intracomEvidence={route:workspaceApplicationRouteAccess(location.hash,WORK_MANAGEMENT_WORKSPACE_ID).allowed,
  active:sidebarActiveRoute(location.hash),foreign:workspaceApplicationRouteAccess(location.hash,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa').allowed,
  noForeignNav:workspaceApplicationsForNavigation('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',[]).length===0};
window.disposeIntracom=()=>sync();
await sync({container,auth,userId:auth.userId,workspaceId:WORK_MANAGEMENT_WORKSPACE_ID});
</script></body></html>`;
const viteServer=await createViteServer({server:{middlewareMode:true},appType:'custom',logLevel:'error'});
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(html);return;}
  viteServer.middlewares(req,res,()=>{if(!res.headersSent){res.writeHead(404);res.end();}});
});
let browser;
const evidence=[];
try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
  const origin='http://127.0.0.1:'+server.address().port;
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
    const page=await browser.newPage({viewport});const errors=[],outside=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',request=>{if(!request.url().startsWith(origin+'/'))outside.push(request.url());});
    await page.goto(origin+'/#/intracom');await page.getByRole('heading',{name:'Discussion Feed'}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.intracomEvidence),{route:true,active:'intracom',foreign:false,noForeignNav:true});
    assert.equal(await page.getByRole('link',{name:'IntraCom Portal',exact:true}).count(),1);

    const feedViews = [
      ['All Departments', 5],
      ['My Department', 3],
      ['Assigned to Me', 3],
      ['Following', 3],
      ['Closed', 2],
    ];
    for (const [label, count] of feedViews) {
      await page.getByRole('button', { name: label, exact: true }).click();
      assert.equal(await page.locator('.ic-thread').count(), count, label + ' feed count');
    }
    await page.getByRole('button', { name: 'All Departments', exact: true }).click();

    const feedFilter = page.locator('[data-ic-form="filter"]');
    await feedFilter.getByLabel('Search').fill('demo');
    await feedFilter.getByLabel('Sort').selectOption('latest');
    await feedFilter.getByRole('button', { name: 'Apply filters' }).click();
    assert.match(
      await page.locator('.ic-thread-card__title').first().getAttribute('aria-label'),
      /^IC-0001/,
      'Latest sorting keeps the earliest reference first when activity timestamps tie.',
    );
    await feedFilter.getByLabel('Sort').selectOption('relevance');
    await feedFilter.getByRole('button', { name: 'Apply filters' }).click();
    assert.match(
      await page.locator('.ic-thread-card__title').first().getAttribute('aria-label'),
      /^IC-0003/,
      'Relevance sorting promotes the title match above tag and body matches.',
    );

    await feedFilter.getByLabel('Search').fill('Demo progress update');
    await feedFilter.getByRole('button', { name: 'Apply filters' }).click();
    assert.equal(await page.locator('.ic-thread').count(), 2, 'Search includes visible replies.');
    await feedFilter.getByLabel('Search').fill('Sample outcome recorded');
    await feedFilter.getByRole('button', { name: 'Apply filters' }).click();
    assert.equal(await page.locator('.ic-thread').count(), 2, 'Search includes resolution summaries.');

    await feedFilter.getByLabel('Search').fill('');
    await feedFilter.getByLabel('Department').selectOption('Sales & Marketing');
    await feedFilter.getByLabel('Priority').selectOption('High');
    await feedFilter.getByLabel('Status').selectOption('Open');
    const today = await page.evaluate(() =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date()),
    );
    await feedFilter.getByLabel('From').fill(today);
    await feedFilter.getByLabel('To').fill(today);
    await feedFilter.getByLabel('Sort').selectOption('latest');
    await feedFilter.getByRole('button', { name: 'Apply filters' }).click();
    assert.equal(await page.locator('.ic-thread').count(), 1, 'Department, priority, status and date filters combine.');
    assert.match(
      await page.locator('.ic-thread-card__title').first().getAttribute('aria-label'),
      /^IC-0001/,
    );

    await feedFilter.getByRole('button', { name: 'Clear' }).click();
    assert.equal(await page.locator('.ic-thread').count(), 5, 'Clear resets the applied filters and visible controls.');
    await page.getByRole('button', { name: 'Open · 1', exact: true }).click();
    assert.equal(await page.locator('.ic-thread').count(), 1, 'Status metrics filter the feed.');
    assert.equal(await feedFilter.getByLabel('Status').inputValue(), 'Open');
    await page.getByRole('button', { name: 'Open · 1', exact: true }).click();
    assert.equal(await page.locator('.ic-thread').count(), 5, 'Selecting the active status metric clears that status filter.');
    assert.equal(await feedFilter.getByLabel('Status').inputValue(), '');

    for(const theme of ['light','dark']){
      await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
      await page.getByRole('button',{name:'Daily Toolbox',exact:true}).click();
      await page.getByRole('button',{name:'Open · 1',exact:true}).waitFor();
      for(const [label,count] of [['Open',1],['In Progress',1],['Waiting for Input',1],['Closed',2]]){
        await page.getByRole('button',{name:label+' · '+count,exact:true}).click();
        assert.equal(await page.locator('.ic-thread').count(),count);
      }
      await page.getByRole('button',{name:'Waiting for Input · 1',exact:true}).click();
      assert.ok(await page.getByText(/Waiting on .*0 day\(s\)/).isVisible());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal page overflow');
      const heading=page.getByRole('heading',{name:'Daily Toolbox'});assert.ok(await heading.isVisible());
      evidence.push({viewport,theme,toolboxCounts:[1,1,1,2],color:await heading.evaluate(el=>getComputedStyle(el).color)});
    }
    assert.notEqual(evidence.at(-1).color,evidence.at(-2).color,'Dark mode must change actual foreground');
    await page.getByRole('button',{name:'New Thread',exact:true}).click();
    const create=page.locator('[data-ic-form="create"]');
    await create.getByLabel('Type',{exact:true}).selectOption('Issue');
    await create.getByLabel('Title',{exact:true}).fill('Browser demo issue');
    await create.getByLabel('Description',{exact:false}).fill('Browser synthetic body');
    await create.getByLabel('Owner (optional)').selectOption('demo-2');
    await create.getByLabel('Mention demo participant').selectOption('demo-1');
    await create.getByRole('button',{name:'Save draft'}).click();
    await page.getByRole('button',{name:'Discussion Feed',exact:true}).click();
    await page.getByRole('button',{name:'New Thread',exact:true}).click();
    assert.equal(await create.getByLabel('Title',{exact:true}).inputValue(),'Browser demo issue');
    await create.getByRole('button',{name:'Publish thread'}).click();
    await page.getByRole('heading',{name:'Browser demo issue'}).waitFor();
    await page.getByRole('button',{name:'Pin thread',exact:true}).click();
    await page.getByRole('button',{name:'Department Workspaces',exact:true}).click();
    await page.getByRole('button',{name:/^Engineering & Technical Services · /}).click();
    await page.getByRole('heading',{name:'Pinned threads · 1'}).waitFor();
    await page.getByRole('button',{name:/IC-0007 · Browser demo issue/}).click();
    const edit=page.locator('[data-ic-form="edit"]');
    await edit.getByLabel('Edit description').fill('**Bold** *italic* [Plan](https://example.com/plan) <img src=x onerror=alert(1)>');
    await edit.getByRole('button',{name:'Save revision'}).click();
    const currentDescription=page.locator('.ic-thread-current-description .ic-formatted');
    assert.equal(await currentDescription.locator('strong').textContent(),'Bold');
    assert.equal(await currentDescription.locator('em').textContent(),'italic');
    assert.equal(await currentDescription.locator('a').getAttribute('href'),'https://example.com/plan');
    assert.equal(await currentDescription.locator('img').count(),0);
    await page.getByRole('button',{name:'Unpin thread',exact:true}).click();
    const update=page.locator('[data-ic-form="update"]');
    await update.getByLabel('Status',{exact:true}).selectOption('Waiting for Input');
    await update.getByRole('button',{name:'Save progress'}).click();
    await update.getByRole('alert').waitFor();assert.match(await update.getByRole('alert').textContent(),/requires/);
    await update.getByLabel('Waiting on').fill('Demo Sales');await update.getByLabel('Input needed').fill('Photos');
    await update.getByRole('button',{name:'Save progress'}).click();
    assert.ok(await page.getByText('Waiting on Demo Sales for Photos',{exact:false}).isVisible());
    const reply=page.locator('[data-ic-form="reply"]');
    await reply.getByLabel('Reply',{exact:true}).fill('Synthetic reply');await reply.getByRole('button',{name:'Post reply'}).click();
    await reply.getByLabel('Reply',{exact:true}).fill('Quoted response');
    await reply.getByLabel('Quote reply').selectOption({label:'Synthetic reply'});
    await reply.getByRole('button',{name:'Post reply'}).click();
    assert.equal(await page.locator('.intracom blockquote').textContent(),'Synthetic reply');
    await page.getByRole('button',{name:'Discussion Feed',exact:true}).click();
    const search=page.locator('[data-ic-form="filter"]');
    await search.getByLabel('Search').fill('Synthetic reply');
    await search.getByRole('button',{name:'Apply filters'}).click();
    await page.getByRole('button',{name:'Open matching reply',exact:true}).click();
    assert.match(await page.evaluate(()=>document.activeElement.textContent),/Synthetic reply/);
    const close=page.locator('[data-ic-form="close"]');
    await close.getByLabel('Closing outcome').selectOption('Resolved');
    await close.getByLabel('Resolution summary').fill('Browser resolution');
    await close.getByRole('button',{name:'Close thread',exact:true}).click();
    await page.getByText('This thread is closed and read-only.').waitFor();
    assert.equal(await reply.count(),0);
    const reopen=page.locator('[data-ic-form="reopen"]');
    await reopen.getByLabel('Reopening reason').fill('Browser follow-up');
    await reopen.getByRole('button',{name:'Reopen thread',exact:true}).click();
    await reply.waitFor();
    await page.getByRole('button',{name:'Daily Toolbox',exact:true}).click();
    await page.getByRole('button',{name:'Open · 1',exact:true}).waitFor();
    await page.getByRole('button',{name:'Show live',exact:true}).click();
    await page.getByRole('button',{name:'Open · 2',exact:true}).click();
    assert.equal(await page.locator('.ic-thread').count(),2);
    await page.getByLabel('Demo participant').selectOption('demo-1');
    await page.getByRole('button',{name:/^Notifications/}).click();
    assert.ok(await page.getByRole('button',{name:'Published · Browser demo issue'}).isVisible());
    await page.getByRole('button',{name:'Published · Browser demo issue'}).click();
    await page.getByRole('heading',{name:'Browser demo issue'}).waitFor();
    await page.getByRole('button',{name:'Management Reports',exact:true}).click();
    await page.getByRole('heading',{name:'Weekly activity',exact:true}).waitFor();
    await page.getByRole('button',{name:'Monthly Top 3',exact:true}).click();
    assert.ok(await page.getByRole('heading',{name:/Demo Engineer · /}).isVisible());
    const keyboardTarget=page.getByRole('button',{name:'Discussion Feed',exact:true});
    await keyboardTarget.focus();await page.keyboard.press('Enter');
    await page.getByRole('heading',{name:'Discussion Feed'}).waitFor();
    await page.reload();
    await page.getByRole('heading',{name:'Discussion Feed'}).waitFor();
    await page.getByRole('button',{name:/IC-0007 · Browser demo issue/}).click();
    assert.equal(await page.locator('.ic-timeline-item__body .ic-formatted').filter({hasText:'Quoted response'}).count(),1);
    const transfer=page.locator('[data-ic-form="transfer"]');
    await transfer.getByLabel('Destination workspace').selectOption('IT');
    assert.deepEqual(await transfer.getByLabel('Destination owner').locator('option').evaluateAll(els=>els.map(e=>e.value)),['','demo-3']);
    await transfer.getByLabel('Destination owner').selectOption('demo-3');
    await transfer.getByRole('button',{name:'Transfer thread'}).click();
    await page.getByText('Author: Demo Engineer · Owner: Demo IT',{exact:false}).waitFor();
    assert.equal(await update.getByLabel('Owner',{exact:true}).inputValue(),'demo-3');
    await update.getByLabel('Priority',{exact:true}).selectOption('High');
    await update.getByRole('button',{name:'Save progress'}).click();
    await page.getByText('IC-0007 · IT · Issue · High · Open',{exact:true}).waitFor();
    await page.evaluate(()=>window.disposeIntracom());assert.equal(await page.locator('.intracom').count(),0);
    assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
    await page.close();
  }
  console.log('CP_IC_CRM_01_BROWSER_PASS '+JSON.stringify(evidence));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));await viteServer.close();}
