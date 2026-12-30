/** CP-WS-TEAMS-OJT-03 — OJT interns are managed in Manage workspace -> Teams. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderOjtManager,renderTeamsPanel,OJT_LATE_RULES} from '../manage-workspace.js';

const shared='d613280d-907b-418f-b872-c0f6dd53e580';
const intern=(n,name,active=true)=>({id:'b0000000-0000-4000-8000-0000000000'+String(n).padStart(2,'0'),name,active});
const groups=[{userId:shared,enabled:true,interns:[intern(1,'Clive Owen N. Delima'),intern(2,'Marvin F. Otoo',false)]}];
const rules=new Map([[intern(1).id,'extended']]);
const people=[{id:shared,name:'OJT'}];

test('late rules are Regular, Extended and Flexible (Regular is stored as standard)',()=>{
 assert.deepEqual(OJT_LATE_RULES.map(r=>[r[0],r[1]]),[['standard','Regular'],['extended','Extended'],['flexible','Flexible']]);
});

test('OJT manager lists interns with their rule and status, login toggle and add form',()=>{
 const html=renderOjtManager({status:'ready',groups,rules,people});
 assert.match(html,/Intern list/);
 assert.match(html,/1 active/);
 assert.match(html,/Clive Owen N\. Delima<\/span>[\s\S]*?<span class="aps-ws-role-chip">Extended/);
 assert.match(html,/Marvin F\. Otoo<\/span>[\s\S]*?<span class="aps-ws-role-chip">Regular[\s\S]*?Inactive[\s\S]*?data-aps-ws-ojt-action="activate"/);
 assert.match(html,/Shared login enabled[\s\S]*data-aps-ws-ojt-action="disable-login" data-group="d613280d/);
 assert.match(html,new RegExp('data-aps-ws-ojt-add="'+shared+'"'));
});

test('editing an intern asks for a reason with the late rule',()=>{
 const html=renderOjtManager({status:'ready',groups,rules,people,editing:intern(1).id});
 assert.match(html,/data-aps-ws-ojt-edit="b0000000-0000-4000-8000-000000000001" data-group="d613280d-907b-418f-b872-c0f6dd53e580" data-rule="extended"/);
 assert.match(html,/name="reason"[^>]+placeholder="Reason \(needed when the late rule changes\)"/);
 assert.match(html,/<option value="extended" selected>Extended/);
});

test('loading, error and empty states; denied hides the section',()=>{
 assert.match(renderOjtManager({status:'loading'}),/Loading interns…/);
 assert.match(renderOjtManager({status:'error',message:'Boom'}),/Boom[\s\S]*data-aps-ws-ojt-action="retry"/);
 assert.match(renderOjtManager({status:'ready',groups:[]}),/No shared OJT login is set up/);
 const base={people:[],departments:[],renderAvatar:()=>'',canManage:true,page:'ojt'};
 assert.doesNotMatch(renderTeamsPanel({...base,ojt:{status:'denied'}}),/Intern list|OJT Interns/);
 assert.match(renderTeamsPanel({...base,ojt:{status:'ready',groups,rules}}),/Intern list/);
 assert.match(renderOjtManager({status:'ready',groups:[{...groups[0],interns:[intern(3,'<b>x</b>')]}],rules:new Map(),people}),/&lt;b&gt;x&lt;\/b&gt;/);
});

test('app manages interns through the existing audited TimeTracker OJT functions',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/db\.nativeApplicationBoardContext\('time-tracker'\)/);
 assert.match(app,/timeTrackerOjt\.admin\(scope\),timeTrackerOjt\.lateRules\(scope\)/);
 assert.match(app,/timeTrackerOjt\.setIntern\(scope,\{userId:ojtAdd\.dataset\.apsWsOjtAdd,id:null,name,active:true\}\)/);
 assert.match(app,/timeTrackerOjt\.setLateRule\(scope,\{internId:id,expectedRule:before,rule,reason\}\)/);
 assert.match(app,/timeTrackerOjt\.setGroup\(scope,group,action==='enable-login'\)/);
 assert.match(app,/if\(rule!==before&&!reason\)/);
 assert.match(app,/status:'denied'/);
});
