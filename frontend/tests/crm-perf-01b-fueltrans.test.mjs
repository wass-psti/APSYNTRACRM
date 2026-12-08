import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyFuelTransRead,isFuelTransBadgeCountRead} from '../../scripts/cp-crm-perf-01b-fueltrans.mjs';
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
 assert.match(browser,/six KPI counts \+ sidebar badge total/);
 assert.match(browser,/inactive-tab total \+ sidebar badge total/);
});

test('FuelTrans active sidebar badge read is distinguished from KPI counts',()=>{
 const query=new URLSearchParams({select:'id',limit:'1',offset:'0',status:'in.("Open","Under L1 Review")'});
 const base='http://127.0.0.1:3000/rest/v1/fueltrans_tickets?';
 assert.equal(isFuelTransBadgeCountRead(base+query.toString()),true);
 assert.equal(isFuelTransBadgeCountRead(base+'select=id&limit=1&status=eq.Open'),false);
 assert.equal(isFuelTransBadgeCountRead(base+'select=*&limit=25&status=in.%28%22Open%22%29'),false);
});

test('FuelTrans benchmark waits for a fresh sidebar badge response before measuring navigation',()=>{
 const browser=readFileSync('scripts/cp-crm-perf-01b-fueltrans.mjs','utf8');
 assert.match(browser,/page\.waitForResponse\(response=>isFuelTransBadgeCountRead\(response\.url\(\)\)/);
 assert.match(browser,/const badgeResponse=await badgeRead/);
 assert.match(browser,/badgeResponse\.ok\(\)/);
});
