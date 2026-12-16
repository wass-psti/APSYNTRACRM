import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const source=readFileSync('frontend/fueltrans/app.js','utf8');
const start=source.indexOf('function layout(content){');
const end=source.indexOf('// CP-FT-NAV-01:',start);
const layout=source.slice(start,end);

test('FuelTrans creates its shell once and updates the existing main content only when needed',()=>{
 assert.match(layout,/const existing=root\.querySelector\('\.ft-application'\)/);
 assert.match(layout,/if\(!existing\)\{\s*root\.innerHTML=markup/);
 assert.equal((layout.match(/root\.innerHTML/g)||[]).length,1);
 assert.match(layout,/currentMain\.innerHTML!==nextMain\.innerHTML/);
 assert.match(layout,/currentMain\.innerHTML=nextMain\.innerHTML/);
 assert.match(layout,/existing\.dataset\.ftRoute=state\.route|renderedApp\.dataset\.ftRoute=state\.route/);
});

test('same-route FuelTrans refresh preserves active editing controls and dirty forms',()=>{
 assert.match(layout,/const routeChanged=previousRoute!==state\.route/);
 assert.match(layout,/const editing=!presentationChanged&&currentMain\?\.contains\(active\)/);
 assert.match(layout,/active\?\.matches\?\.\('input,textarea,select,\[contenteditable="true"\]'\)/);
 assert.match(layout,/const dirty=!presentationChanged&&dirtyControlTracker\.hasDirtyControls\(\)/);
 assert.match(layout,/!editing&&!dirty/);
});

test('FuelTrans refresh updates preserve the shell, scroll position and stable focus where possible',()=>{
 assert.match(layout,/const currentNav=existing\.querySelector\('\.ft-navigation'\)/);
 assert.match(layout,/currentMain\.scrollTop=scrollTop/);
 assert.match(layout,/currentMain\.scrollLeft=scrollLeft/);
 assert.match(layout,/target\?\.focus\?\.\(\{preventScroll:true\}\)/);
 assert.match(layout,/const refreshSelect=root\.querySelector\('#auto-refresh25'\)/);
 assert.match(layout,/const button=root\.querySelector\('#refresh'\)/);
});

test('host-triggered FuelTrans refresh remains suppressed while an editor is active or dirty',()=>{
 const start=source.indexOf('const refreshFromHost=');
 const end=source.indexOf('root.addEventListener(\'apsyntra:refresh\'',start);
 const refresh=source.slice(start,end);
 assert.match(refresh,/focused\?\.matches\?\.\('input,textarea,select,\[contenteditable="true"\]'\)/);
 assert.match(refresh,/dirtyControlTracker\.hasDirtyControls\(\)/);
});

test('FuelTrans resets scroll on explicit route changes but preserves it for same-route refreshes',()=>{
 assert.match(layout,/const scrollTop=presentationChanged\?0:currentMain\.scrollTop/);
 assert.match(layout,/const scrollLeft=presentationChanged\?0:currentMain\.scrollLeft/);
 assert.match(layout,/const focusKey=!presentationChanged&&active/);
 assert.match(layout,/if\(presentationChanged\|\|markupChanged\)/);
});

test('FuelTrans application module remains syntactically valid',()=>{
 const result=spawnSync(process.execPath,['--check','frontend/fueltrans/app.js'],{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr||result.stdout);
});

test('FuelTrans treats user, workspace, client and role changes as a new presentation scope',()=>{
 assert.match(layout,/const layoutScope=\[state\.user\?\.id\|\|\x27\x27,state\.active\?\.workspace_id\|\|\x27\x27/);
 assert.match(layout,/const scopeChanged=previousScope!==layoutScope/);
 assert.match(layout,/const presentationChanged=routeChanged\|\|scopeChanged/);
 assert.match(layout,/if\(!sameLinks\|\|scopeChanged\)currentNav\.innerHTML=nextNav\.innerHTML/);
 assert.match(layout,/renderedApp\.dataset\.ftScope=layoutScope/);
});

test('successful FuelTrans workflow submissions clear only their own form before refresh',()=>{
 const start=source.indexOf('function openWorkflowReasonDialog(');
 const end=source.indexOf('function evidencePanel(',start);
 const workflow=source.slice(start,end);
 assert.match(workflow,/dirtyControlTracker\.clearWithin\(form\)/);
 assert.match(workflow,/submitTicketAction\(t,'status:'\+status,text,form\)/);
 assert.match(workflow,/submitTicketAction\(t,'note',text,f\)/);
 const actionStart=source.indexOf('async function submitTicketAction(');
 const actionEnd=source.indexOf('function evidencePanel(',actionStart);
 const action=source.slice(actionStart,actionEnd);
 assert.ok(action.indexOf('await updateTicket(')<action.indexOf('dirtyControlTracker.clearWithin(sourceForm)'));
 assert.ok(action.indexOf('dirtyControlTracker.clearWithin(sourceForm)')<action.indexOf('await go(`ticket/'));
});

test('closed workflow dialogs do not retain active-editor focus protection',()=>{
 assert.match(layout,/!active\?\.closest\?\.\('dialog:not\(\[open\]\)'\)/);
});
