import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyFuelTransRead} from '../../scripts/cp-crm-perf-01b-fueltrans.mjs';
test('counts and lists are distinguished without retaining user-specific query values',()=>{
 const base='http://127.0.0.1:3000';
 assert.equal(classifyFuelTransRead(base+'/rest/v1/fueltrans_tickets?select=id&limit=1'),'ticket-count');
 assert.equal(classifyFuelTransRead(base+'/fueltrans_tickets?select=*&limit=6'),'ticket-list');
 assert.equal(classifyFuelTransRead(base+'/rest/v1/fueltrans_memberships?select=id'),'membership');
 assert.equal(classifyFuelTransRead(base+'/frontend/config.js'),null);
});

test('FuelTrans performance browser selector matches the current ticket queue markup',()=>{
 const browser=readFileSync('scripts/cp-crm-perf-01b-fueltrans.mjs','utf8');
 const app=readFileSync('frontend/fueltrans/app.js','utf8');
 assert.match(browser,/\.ft-list-page\.ft-queue-page/);
 assert.match(app,/class="ft-list-page ft-queue-page"/);
 assert.doesNotMatch(browser,/\.ft-queue-panel/);
});

test('FuelTrans benchmark records the queue tab and sidebar badge count reads',()=>{
 const browser=readFileSync('scripts/cp-crm-perf-01b-fueltrans.mjs','utf8');
 assert.match(browser,/expectedCountRequests=destination==='dashboard'\?7:2/);
 assert.match(browser,/six KPI counts \+ sidebar badge total/);\n assert.match(browser,/inactive-tab total \+ sidebar badge total/);
});
