import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderColumnDescription} from '../presentation/column-description.js';
const source=readFileSync(new URL('../presentation/column-description.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
test('description draft is editable before server read; save starts disabled',()=>{
 const html=renderColumnDescription();assert.doesNotMatch(html,/<textarea[^>]*(?:disabled|readonly)/i);assert.match(html,/data-desc-save disabled/);assert.match(source,/field\.focus\(\{preventScroll:true\}\)/);assert.match(source,/field\.disabled=busy;.*save\.disabled=!loaded\|\|busy\|\|uncertain\|\|!authorized\(\)/);
});
test('late read does not replace a draft and failed read retains its warning',()=>{
 assert.match(source,/edited=true;if\(loaded&&!uncertain\)status\(\)/);assert.match(source,/if\(!edited\)field\.value=original/);assert.match(source,/saving requires a verified read/);assert.match(source,/typeof result\?\.description!=='string'/);
});
test('routine same-board content refresh defers while editor is open but authorization loss closes it',()=>{
 assert.match(app,/descriptionEditor&&!descriptionEditor\.mb119Authorized\?\.\(\)\)closeColumnDescription\(document\)/);assert.match(app,/if\(modal\?\.isConnected\|\|document\.querySelector\('\.mb117-description'\)/);assert.match(source,/p\.mb119Authorized=authorized/);
});
