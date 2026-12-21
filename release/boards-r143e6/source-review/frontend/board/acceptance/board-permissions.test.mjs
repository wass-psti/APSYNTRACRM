import test from 'node:test';
import assert from 'node:assert/strict';
import {PERMISSION_CATEGORIES,permissionRows} from '../presentation/board-permissions.js';
import {renderBoardOptions} from '../presentation/board-options.js';
test('eight reference categories and row coverage',()=>{assert.deepEqual(PERMISSION_CATEGORIES,['Items','Subitems','General','Updates','Columns','Groups','Views','Forms']);assert.deepEqual(PERMISSION_CATEGORIES.map(c=>permissionRows(c).length),[11,7,15,3,5,9,4,5]);});
test('missing effective permission data never grants access',()=>{for(const category of PERMISSION_CATEGORIES)assert.ok(permissionRows(category).every(r=>r.status==='unknown'));});
test('only existing explicit UI gates are reflected; other rights remain unknown',()=>{const rows=permissionRows('General',{rename:true,import:false});assert.equal(rows.find(r=>r.label==='Rename Board').status,'allowed');assert.equal(rows.find(r=>r.label==='Import data').status,'blocked');assert.equal(rows.find(r=>r.label==='Delete files').status,'unknown');});
test('permissions opens local modal; original guarded members action remains in settings',()=>{const html=renderBoardOptions({canImport:true});assert.match(html,/data-mb-option-local="permissions"/);assert.match(html,/id="mb-options-settings"[^>]*>[\s\S]*?data-action="board-members"/);assert.match(html,/data-mb-perm-import="true"/);assert.match(html,/data-mb-perm-rename="false"/);});
