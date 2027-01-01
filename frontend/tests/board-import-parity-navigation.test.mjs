import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderBoardOptions} from '../board/presentation/board-options.js';
test('More actions import uses current custom item terminology without changing access',()=>{
 const html=renderBoardOptions({canImport:true,importPlural:'purchase orders'});
 assert.match(html,/id="mb-options-more"[\s\S]*data-action="board-import"[\s\S]*Import purchase orders/);
 assert.match(renderBoardOptions({canImport:true,importPlural:'<unsafe>'}),/Import &lt;unsafe&gt;/);
 assert.doesNotMatch(renderBoardOptions({canImport:false}),/data-action="board-import"/);
});
test('workspace import entry calls the same signed wizard as new board modal',()=>{
 const sidebar=readFileSync('frontend/sidebar-content-ui.js','utf8');
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(sidebar,/if \(model.canCreateBoard\) \{[\s\S]*label:'More'[\s\S]*label:'Import data'[\s\S]*label:'Excel \/ CSV'[\s\S]*api.importSpreadsheet\(null\)/);
 assert.match(app,/importSpreadsheet:folderId=>openSpreadsheetImport\(folderId\)/);
 assert.match(app,/data-create-board-spreadsheet[^\n]+openSpreadsheetImport\(folderId,modal\)/);
 assert.match(app,/function openSpreadsheetImport[\s\S]*await openSpreadsheetBoardWizard\(\{api:db,auth,workspaceId,workspaceLabel,/);
});
