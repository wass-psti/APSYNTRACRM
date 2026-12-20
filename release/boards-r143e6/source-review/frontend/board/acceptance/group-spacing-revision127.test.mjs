import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../presentation/monday-board.css',import.meta.url),'utf8');
const rules=css.slice(css.indexOf('/* Revision 127 —'),css.indexOf('/* Revision 128 —')); // Scope to this revision's rules.
test('expanded header and inline editor share compact geometry',()=>{
 assert.match(rules,/:is\(\.group-heading\.mb122-group-heading\.mb123-group-heading:not\(\.board-group-editing\),\.group-heading\.mb124-inline-group\)\{height:32px!important;min-height:32px!important;margin-bottom:4px!important;gap:3px!important;/);
 assert.match(rules,/margin-inline-end:11px!important/);
});
test('desktop gutter and narrow-screen rules remain separate',()=>{
 assert.match(rules,/@media\(min-width:701px\)\{\n[^\n]*margin-inline-start:-28px!important/);
 assert.match(rules,/@media\(max-width:700px\)\{\n[^\n]*margin-inline-end:3px!important/);
 assert.doesNotMatch(rules,/mb123-collapsed|\.mb-board-grid\s*\{/);
 for(const selector of rules.split('\n').filter(s=>s.startsWith('#app')))assert.match(selector,/:not\(\.aps-time-tracker-shell\):not\(\.aps-fund-tracker-shell\):not\(\.aps-tradelink-shell\):not\(\.aps-fueltrack-shell\):has\(\.board-draggable-tabs\)/);
});
