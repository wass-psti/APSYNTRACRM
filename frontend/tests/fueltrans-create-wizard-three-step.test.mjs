import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SOURCE_CREATE_STEPS} from '../fueltrans/ticket-create16.js';

const app=await readFile(new URL('../fueltrans/app.js',import.meta.url),'utf8');
const css=await readFile(new URL('../fueltrans/operational-design02.css',import.meta.url),'utf8');
const start=app.indexOf('function createForm(){');
const end=app.indexOf('\nasync function recordedStations',start);
const createForm=app.slice(start,end);

test('FuelTrans ticket creation exposes exactly three stages',()=>{
 assert.deepEqual(SOURCE_CREATE_STEPS,['Client & Location','Classification','Issue Details']);
 assert.equal([...createForm.matchAll(/data-create-stage="/g)].length,3);
 assert.doesNotMatch(createForm,/data-create-stage="[34]"/);
 assert.match(createForm,/data-go-stage=/);
});

test('step navigation is not gated by incomplete form fields',()=>{
 const nextStart=createForm.indexOf("document.getElementById('create-next').onclick=");
 const nextEnd=createForm.indexOf('\n form.onsubmit=async e=>',nextStart);
 const nextHandler=createForm.slice(nextStart,nextEnd);
 assert.doesNotMatch(nextHandler,/checkValidity|reportValidity|validateSourceTicketDraft|validateBatchStations/);
 assert.match(createForm,/form\.onsubmit=async e=>\{e\.preventDefault\(\);if\(step!==2\|\|state\.busy\)return;/);
});

test('final submit readiness validates required fields across all three stages',()=>{
 assert.match(createForm,/function updateSubmitState\(\)/);
 assert.match(createForm,/form\.checkValidity\(\)/);
 assert.match(createForm,/validateSourceTicketDraft\(readInput\(\),state\.active\)/);
 assert.match(createForm,/button\.disabled=!enabled/);
 assert.match(createForm,/source-create-completion/);
});

test('the three-stage layout retains existing ticket data and contact workflows',()=>{
 for(const field of ['client','stationId','stationName','category','systemType','priority','impactLevel','title','description','reportingChannel','contactName','contactPhone','handoverFlag','escalationJustification','affectedTransactions']){
  assert.ok(createForm.includes(\`name="\${field}"\`),\`missing field \${field}\`);
 }
 for(const id of ['find-station-history','batch-station-list','create-evidence-files','create-duplicate-warning','source-create-review']){
  assert.ok(createForm.includes(\`id="\${id}"\`),\`missing existing workflow \${id}\`);
 }
});

test('client cards use all four supplied logos and the enabled submit state is green',()=>{
 for(const client of ['unioil','aramco','rephil','petron'])assert.ok(app.includes(\`./assets/\${client}.webp\`),\`missing \${client} logo\`);
 assert.match(app,/class="source-client-logo"/);
 const latestCss=css.slice(css.lastIndexOf('/* CP-FT-UI-10'));
 assert.match(latestCss,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(latestCss,/create-submit:not\(:disabled\)/);
 assert.match(latestCss,/source-client-logo/);
});
