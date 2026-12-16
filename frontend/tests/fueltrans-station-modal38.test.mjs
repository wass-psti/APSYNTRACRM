import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {missingStationFields} from '../fueltrans/station-manager01.js';

const src=readFileSync(new URL('../fueltrans/station-manager01.js',import.meta.url),'utf8');

test('missingStationFields lists empty required fields in form order',()=>{
 assert.deepEqual(missingStationFields({}),['Station ID','Company','Station Name']);
 assert.deepEqual(missingStationFields({siteId:'4007',network:' ',name:'X'}),['Company']);
 assert.deepEqual(missingStationFields({siteId:'4007',network:'Petron',name:'X'}),[]);
});

test('Add Station renders as a modal dialog with unchanged form contract',()=>{
 assert.match(src,/class="sm-modal-backdrop" data-sm-modal="new"/);
 assert.match(src,/role="dialog" aria-modal="true"/);
 assert.match(src,/data-sm-form="new"/);
 for(const id of ['sm-new-site','sm-new-network','sm-new-name','sm-new-pos','sm-new-bos','sm-new-password'])assert.ok(src.includes(`id="${id}"`),id);
 assert.match(src,/>Add station<\/button>/);
});
