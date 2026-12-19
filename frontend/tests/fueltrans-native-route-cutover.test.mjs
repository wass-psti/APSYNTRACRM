import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fuelTransApplicationHref,parseFuelTransApplicationRoute} from '../fueltrans-application-route.js';

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');

test('FuelTrans launch and ticket routes use their own signed entry',()=>{
 const start=app.indexOf(" if(parts[0]==='fueltrans'){");
 const end=app.indexOf(" if(parts[0]==='tradelink'){",start);
 assert.ok(start>=0&&end>start);
 const entry=app.slice(start,end);
 assert.match(entry,/await loadFuelTransRoute\(\)/);
 assert.doesNotMatch(entry,/loadBoard\(/);
 const alias=app.slice(app.indexOf(' if(parts[1]===FUELTRANS_BOARD_ID){'),app.indexOf(' if(parts[1]===TRADELINK_BOARD_ID){'));
 assert.match(alias,/fuelTransApplicationHref\(legacy\.join\(/);
 assert.match(alias,/return onRoute\(\)/);
 const helper=app.slice(app.indexOf('async function loadFuelTransRoute()'),app.indexOf('async function loadBoard('));
 assert.match(helper,/db\.allowed\(boardId,'view'\)/);
 assert.match(helper,/detail\.board\.workspace_id!==workspace/);
 assert.doesNotMatch(helper,/loadBoard\(/);
});

test('FuelTrans preserves the canonical saved ticket address',()=>{
 const ticket='11111111-1111-4111-8111-111111111111';
 const suffix='ticket/'+ticket;
 assert.equal(fuelTransApplicationHref(suffix),'#/fueltrans/'+suffix);
 assert.equal(parseFuelTransApplicationRoute(['fueltrans','ticket',ticket]).canonicalHash,'#/fueltrans/'+suffix);
 assert.equal(parseFuelTransApplicationRoute(['fueltrans','dashboard']).canonicalHash,'#/fueltrans');
});
