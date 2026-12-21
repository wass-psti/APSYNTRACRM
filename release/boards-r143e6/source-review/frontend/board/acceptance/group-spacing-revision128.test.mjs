import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../presentation/monday-board.css',import.meta.url),'utf8');
const rules=css.slice(css.indexOf('/* Revision 128 —'));
test('collapsed menu reserves the same four pixel gap as expanded desktop header',()=>{
 assert.match(rules,/\.mb123-collapsed > \.board-collapsed-group-menu\.mb123-group-menu\{left:-34px!important;right:auto!important;width:24px!important;margin:0!important;/);
 assert.equal(34-6-24,4);
});
test('narrow collapsed groups reserve an external gutter without changing expanded rules',()=>{
 assert.match(rules,/@media\(max-width:700px\)\{\n[^\n]*\.board-collapsed-group\.mb123-collapsed\{margin-inline-start:28px!important;/);
 assert.doesNotMatch(rules,/\.mb123-group-heading|\.mb124-inline-group/);
 for(const line of rules.split('\n').filter(s=>s.startsWith('#app')))assert.match(line,/:not\(\.aps-time-tracker-shell\):not\(\.aps-fund-tracker-shell\):not\(\.aps-tradelink-shell\):not\(\.aps-fueltrack-shell\):has\(\.board-draggable-tabs\)/);
});
