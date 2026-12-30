/** CP-WS-TEAMS-PAGES-08 — Teams is split into separate, addressable pages. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TEAMS_PAGES,availableTeamsPages,ojtAccounts,ojtDepartmentName,renderTeamsPanel,teamsPageKey,workspaceTabHref} from '../manage-workspace.js';

const id=n=>'a0000000-0000-4000-8000-0000000000'+String(n).padStart(2,'0');
const person=(n,name,department,extra={})=>({id:id(n),name,department,jobTitle:null,workspaceRole:'member',...extra});
const people=[person(1,'Bea Cruz','Engineering'),person(2,'OJT','OJT'),person(3,'Clive Owen N. Delima','OJT'),
 person(4,'Marvin F. Otto','OJT'),person(5,'Kin Marlou C Tolentin','Engineering')];
const interns=['Clive Owen N. Delima','Marvin F. Otoo','Kin Marlou C. Tolentin','Gerald James Raagas'].map((name,i)=>({id:id(50+i),name,active:true}));
const groups=[{userId:id(2),enabled:true,interns}];
const emails=new Map([[id(2),'shared@example.invalid'],[id(3),'clive@example.invalid']]);
const base={people,departments:['Engineering','OJT'],renderAvatar:()=>'',canManage:true,appRoles:true,
 ojt:{status:'ready',groups,rules:new Map(),emails},accounts:{status:'ready',invites:[]}};
const keys=options=>availableTeamsPages(options).map(([key])=>key);

test('pages have their own address; an unknown page opens the first one',()=>{
 assert.deepEqual(TEAMS_PAGES.map(([key])=>key),['departments','roles','app-roles','ojt','accounts']);
 assert.equal(teamsPageKey('nope'),'departments');
 assert.equal(workspaceTabHref('teams','ojt'),'#/workspace/teams/ojt');
 assert.equal(workspaceTabHref('content','ojt'),'#/workspace/content');
});

test('the page bar lists only what the person can open',()=>{
 assert.deepEqual(keys(base),['departments','roles','app-roles','ojt','accounts']);
 assert.deepEqual(keys({}),['departments','roles']);
 assert.deepEqual(keys({...base,ojt:{status:'denied'},accounts:{status:'denied'}}),['departments','roles','app-roles']);
 const html=renderTeamsPanel({...base,appRoles:false,page:'app-roles'});
 assert.match(html,/not available to your account/);
 assert.doesNotMatch(html,/data-aps-ws-app-roles-slot/);
});

test('each page shows its own work and nothing else',()=>{
 const parts={departments:/class="aps-ws-directory"/,roles:/aps-ws-roles-table/,'app-roles':/data-aps-ws-app-roles-slot/,ojt:/aria-label="OJT accounts"/,accounts:/New employee accounts/};
 for(const page of Object.keys(parts)){
  const html=renderTeamsPanel({...base,page});
  for(const [key,pattern] of Object.entries(parts))assert.equal(pattern.test(html),key===page,page+' / '+key);
  assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
 }
});

test('OJT accounts: shared login, the department, and accounts with an intern name',()=>{
 const list=ojtAccounts({people,groups,department:'OJT'});
 const by=Object.fromEntries(list.map(a=>[a.person.name,a]));
 assert.deepEqual(list.map(a=>a.person.name),['OJT','Clive Owen N. Delima','Kin Marlou C Tolentin','Marvin F. Otto']);
 assert.equal(by.OJT.shared,true);
 assert.equal(by['Clive Owen N. Delima'].intern.name,'Clive Owen N. Delima');
 assert.equal(by['Kin Marlou C Tolentin'].intern.name,'Kin Marlou C. Tolentin','punctuation does not matter');
 assert.equal(by['Marvin F. Otto'].intern,null,'a near spelling is never treated as the same person');
 assert.equal(by['Marvin F. Otto'].similar.name,'Marvin F. Otoo');
});

test('OJT page shows both of an intern\u2019s accounts and explains mismatches',()=>{
 const html=renderTeamsPanel({...base,page:'ojt'});
 const row=html.slice(html.indexOf('Clive Owen N. Delima</span>'),html.indexOf('Marvin F. Otoo</span>'));
 assert.match(row,/shared@example\.invalid/);assert.match(row,/clive@example\.invalid/);
 assert.match(html,/Used by 4 active interns/);
 assert.match(html,/The intern list has “Marvin F\. Otoo”/);
 assert.match(html,/but not in OJT/);
 assert.doesNotMatch(html,new RegExp('id="aps-ws-dept-'+id(2)+'"'),'the shared login keeps its department');
 assert.match(html,new RegExp('id="aps-ws-dept-'+id(3)+'"'));
});

test('OJT accounts leave the department directory only when the OJT page can be opened',()=>{
 const html=renderTeamsPanel({...base,page:'departments'});
 assert.doesNotMatch(html,/Marvin F\. Otto/);
 assert.match(html,/href="#\/workspace\/teams\/ojt"[^>]*>[\s\S]*3 accounts, managed in OJT Interns/);
 assert.match(renderTeamsPanel({...base,ojt:{status:'denied'},page:'departments'}),/Marvin F\. Otto/);
 assert.match(renderTeamsPanel({...base,canManage:false,page:'departments'}),/Marvin F\. Otto/);
});

test('the internship department comes from the catalog flag, then the name',()=>{
 assert.equal(ojtDepartmentName([{kind:'internship',name:'Interns'}],['OJT']),'Interns');
 assert.equal(ojtDepartmentName([],['Engineering','On-The-Job Training (Intern)']),'On-The-Job Training (Intern)');
 assert.equal(ojtDepartmentName([],['Engineering']),null);
});

test('app: pages change in place with history, and an unsaved app role is protected',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/history\[replace\?'replaceState':'pushState'\]/);
 assert.match(app,/nativeRolePage\.dispose\?\.hasDraft\?\.\(\)&&!confirm\('Discard the unsaved role choice\?'\)\)return;\n \}\n workspacePage\.tab=tab/);
 assert.match(app,/ojtEmailKey=\(\)=>state\.adminVerified===true/);
});
