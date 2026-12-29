import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// CP-WS-MGMT-01 replaced the CP-WS-UX-04 picker with the Monday-style dropdown
// and browser; these checks keep the same quality bar for the new markup.
const ui=readFileSync('frontend/workspace-ui.js','utf8');
const css=readFileSync('frontend/workspace-monday.css','utf8');
test('workspace picker and browser keep signed data sources and meaningful labels',()=>{
 assert.match(ui,/data-ws-m-action="browse">'\+workspaceIcon\('layout-grid'\)\+'<span>Browse all<\/span>/);
 assert.match(ui,/aria-label="Search for a workspace"/);
 assert.match(ui,/>Browse all workspaces</);
 assert.match(ui,/data-ws01-filter="'\+id\+'" aria-pressed="'\+\(state\.tab===id\)\+'"/);
 assert.match(ui,/browseWorkspaces\(session\.directory,state\)/);
 assert.match(ui,/options\.lifecycle\.directory\(/);
 assert.match(ui,/requestSignedWorkspaceSwitch/);
 assert.match(ui,/workspaceDetailsFor\(/);
});
test('workspace cards show the verified relation chip and the product line',()=>{
 assert.match(ui,/class="ws-m-card-copy"/);
 assert.match(ui,/'<span class="ws-m-chip">'\+relationLabel\(row\.relation\)\+'<\/span>'/);
 assert.match(ui,/APSYNTRA CRM/);
 assert.match(css,/\.ws-m-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/\.ws-m-chip\{/);
 assert.match(ui,/row\.verifiedScope==='SIGNED_DIRECTORY'/);
 // A relation chip is only rendered for rows the server marks as memberships.
 assert.match(ui,/\(row\.isMember\?!RELATIONS\.has\(row\.relation\):row\.relation!==null\)/);
});
test('workspace creation and invitation retain fail-closed signed behavior',()=>{
 assert.match(ui,/id="ws01-name"/);
 assert.match(ui,/submitWorkspaceCreation\(/);
 assert.match(ui,/role:'member'/);
 assert.match(ui,/Invite people to /);
 assert.match(ui,/Send invitation/);
 assert.match(ui,/validateDirectEmailInvitation\(/);
 assert.match(ui,/options\.sendInvitation\(/);
 assert.match(ui,/\(enabled\?'':'disabled'\)/);
 assert.match(css,/CP-WS-MGMT-01/);
 assert.match(css,/@media \(max-width:760px\)/);
 assert.match(css,/@media \(prefers-reduced-motion:reduce\)/);
 assert.doesNotMatch(css,/url\(\s*https?:|@import/);
});

test('workspace quick search uses a single explicit icon and disables the native search glyph',()=>{
 assert.equal((ui.match(/class="ws-m-menu-search">'\+workspaceIcon\('search'\)/g)||[]).length,1);
 assert.match(css,/\.ws-m-menu-search input,\.ws-m-browse-search input\{[\s\S]*?appearance:none;-webkit-appearance:none/);
 assert.match(css,/\.ws-m-menu-search input::-webkit-search-cancel-button/);
});

test('workspace selector opts out of global search enhancer to prevent duplicate icons',()=>{
 assert.match(ui,/id="ws01-menu-search" type="search"[^']*data-aps-search-native/);
 const enhancer=readFileSync('frontend/search-experience.js','utf8');
 assert.match(enhancer,/data-aps-search-native/);
});

test('browse search places one icon in its own positioned field, bypassing global enhancer',()=>{
 assert.match(ui,/id="ws01-browser-search" type="search"[^']*data-aps-search-native/);
 assert.equal((ui.match(/class="ws-m-browse-search">'\+workspaceIcon\('search'\)/g)||[]).length,1);
 assert.match(css,/\.ws-m-browse-search\{position:relative/);
 assert.match(css,/padding:0 8px 0 32px/);
});
