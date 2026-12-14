import assert from 'node:assert/strict';
import test from 'node:test';
import {sidebarWidthBounds} from '../sidebar-resize.js';
import {sidebarGroupForApplication,renderSidebarPilotGroup} from '../app-sidebar-pilot.js';

test('sidebar sizing bounds retain space for content on small desktops',()=>{
 for(const [shell,max] of [[811,280],[1024,348],[1440,380],[1920,380]]){
  const bounds=sidebarWidthBounds(shell);
  assert.deepEqual(bounds,{min:220,max});
  assert.ok(shell-bounds.max>=530);
 }
});

test('signed applications with known sections render a chevron before readback, never guessed links',()=>{
 const group=sidebarGroupForApplication('project-leads',null);
 assert.deepEqual(group,{selected:null,items:[],deferred:true});
 assert.equal(sidebarGroupForApplication('plain-app',null),null);
 const html=renderSidebarPilotGroup({key:'project-leads',label:'Project Leads',parent:'<a href="#/project-leads" aria-current="page">Project Leads</a>',
  group,active:true,escape:String,chevron:'<svg aria-hidden="true"></svg>'});
 assert.match(html,/data-sidebar-app-deferred/);
 assert.match(html,/aria-expanded="false"/);
 assert.match(html,/aria-controls="aps-app-sections-project-leads"><svg/);
 assert.match(html,/aria-label="Project Leads sections" hidden><\/ul>/);
 assert.doesNotMatch(html,/data-sidebar-child/);
});
