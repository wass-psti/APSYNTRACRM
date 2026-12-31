/** CP-WS-TEAMS-14: teams are departments, contact cards, row arrows and what the counts mean. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseTeams,memberActions,teamActions,teamInitials,renderTeamPage,renderTeamUsers,renderPeoplePicker,teamsErrorMessage} from '../teams/teams-window.js';
import {parsePersonCard,renderPersonCard} from '../organization/person-card.js';
import {mentionRecipients,loadBoardMentionDirectory} from '../board/collaboration/board-update-mentions.js';
import {parseWorkspacePeople,renderTeamsPanel} from '../manage-workspace.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const [ws,ana,ben,cy,it,sales]=[1,2,3,4,11,12].map(id);
const raw=(rest={})=>({contract:'apsyntra-teams-v2',workspaceId:ws,actorId:ana,canManage:false,
 teams:[{id:it,name:'Information Technology',kind:'department',picture:null,canEdit:false,requested:false},{id:sales,name:'Sales & Marketing',kind:'department',picture:'javascript:alert(1)',canEdit:true,requested:false}],
 members:[{teamId:it,userId:ana,owner:false,main:true},{teamId:sales,userId:ana,owner:true,main:false},{teamId:sales,userId:ben,owner:false,main:true}],
 people:[{id:ana,name:'Ana <b>',email:'ana@x.invalid',avatarPath:null,jobTitle:'IT Support'},{id:ben,name:'Ben',email:'',avatarPath:id(9)+'/x.webp',jobTitle:null},{id:cy,name:'Cy',email:'cy@x.invalid',avatarPath:null,jobTitle:null}],
 requests:[{teamId:sales,userId:cy,at:'2026-12-31T00:00:00Z'}],...rest});
const avatar=person=>person.name[0],keys=list=>list.map(([key])=>key);

test('a person can be in several teams with one main team and one job title',()=>{
 const data=parseTeams(raw(),ws,ana);
 assert.deepEqual(data.person(ana).teams,[it,sales]);assert.equal(data.person(ana).mainTeam,it);assert.equal(data.person(ana).jobTitle,'IT Support');
 assert.equal(data.person(ben).avatarPath,null,'a picture of someone else is refused');assert.equal(data.team(sales).picture,null,'only small images are shown');
 assert.equal(parseTeams({...raw(),workspaceId:id(8)},ws,ana),null);assert.equal(parseTeams({...raw(),actorId:ben},ws,ana),null);
 assert.equal(parseTeams({...raw(),members:[{teamId:id(77),userId:ana}]},ws,ana),null);
});
test('Admins manage every team, owners only their own members',()=>{
 let data=parseTeams(raw(),ws,ana),team=data.team(sales),[owner,other]=team.members;
 assert.deepEqual(keys(memberActions(data,team,other)),['owner_on'],'an owner cannot take away a main team');
 assert.deepEqual(keys(memberActions(data,team,owner)),['owner_off','remove']);
 assert.deepEqual(keys(teamActions(data,team)),['picture']);
 assert.deepEqual(keys(memberActions(data,data.team(it),data.team(it).members[0])),[],'a main team is changed by an Admin');
 data=parseTeams(raw({canManage:true,teams:raw().teams.map(t=>({...t,canEdit:true}))}),ws,ana);team=data.team(sales);
 assert.deepEqual(keys(memberActions(data,team,team.members[0])),['main','owner_off','title','remove']);assert.deepEqual(keys(teamActions(data,team)),['rename','picture','delete']);
});
test('team pages escape names and offer joining, requests and adding to the right people',()=>{
 const data=parseTeams(raw(),ws,ana),mine=data.team(sales),users=renderTeamUsers(data,mine,{avatar});
 assert.doesNotMatch(users,/Ana <b>/);assert.match(users,/Main team: Information Technology/);assert.match(users,/data-answer="approve" data-id="[^"]+4"/);assert.match(users,/Team owner/);
 assert.match(renderTeamPage(data,mine),/data-team-add/);assert.match(renderTeamPage(data,mine,{boards:[]}),/Users: 2[\s\S]*Content: 0/);
 const outside=parseTeams(raw({actorId:cy}),ws,cy);
 assert.match(renderTeamPage(outside,outside.team(it)),/data-team-request="request"/);assert.doesNotMatch(renderTeamPage(outside,outside.team(it)),/data-team-add|data-team-menu/);
 const picker=renderPeoplePicker(data,{chosen:new Set([cy]),exclude:new Set([ana]),avatar});
 assert.match(picker,/data-unpick="[^"]+4"/);assert.match(picker,/data-pick="[^"]+3"/);assert.doesNotMatch(picker,/data-pick="[^"]+2"/);
 assert.equal(teamInitials('Engineering (RND)'),'RND');assert.equal(teamInitials('Sales & Marketing'),'SM');assert.equal(teamInitials('On-The-Job Training (Intern)'),'OJ');
 assert.match(teamsErrorMessage({code:'PGRST202',message:'x'}),/database update first/);
});
test('the contact card shows who someone is, and phone and email only when opened',()=>{
 const card=parsePersonCard({contract:'apsyntra-person-card-v1',workspaceId:ws,id:ben,name:'Ben <i>',role:'admin',jobTitle:'IT Support',team:'IT',teams:['Sales'],phone:'032 111',mobile:'0917 000',email:'ben@x.invalid',avatarPath:null},ws,ben);
 const now=new Date('2026-12-31T11:48:00Z'),closed=renderPersonCard(card,{now}),open=renderPersonCard(card,{now,open:true});
 assert.match(closed,/Ben &lt;i&gt;/);assert.match(closed,/7:48 PM, Manila/);assert.match(closed,/>Admin</);assert.match(closed,/IT, Sales/);assert.doesNotMatch(closed,/0917|ben@x/);
 assert.match(open,/data-person-copy="0917 000, 032 111"/);assert.match(open,/data-person-copy="ben@x\.invalid"/);
 assert.match(renderPersonCard({...card,phones:[]},{open:true}),/No phone number yet/);
 assert.equal(parsePersonCard({contract:'apsyntra-person-card-v1',workspaceId:ws,id:ana,name:'x'},ws,ben),null);
});
test('mentioning a team tells its people on this board, once each and never yourself',async()=>{
 const reply={boardId:ws,itemId:it,canEdit:true,itemMembers:[],people:[{id:ana,label:'Ana',self:true},{id:ben,label:'Ben'}],teams:[{id:sales,label:'Sales',members:[ana,ben,cy]},{id:id(13),label:'Empty',members:[cy]}]};
 const directory=await loadBoardMentionDirectory({rpc:async()=>reply},ws,it);
 assert.deepEqual(directory.teams,[{id:sales,label:'Sales',members:[ana,ben]}]);
 assert.deepEqual(mentionRecipients([{id:sales},{id:ben}],directory),[ben]);
 delete reply.teams;assert.deepEqual((await loadBoardMentionDirectory({rpc:async()=>reply},ws,it)).teams,[]);
});
test('the workspace page names teams, main teams and extra teams',()=>{
 const data=parseWorkspacePeople({contract:'apsyntra-workspace-people-v1',workspaceId:ws,people:[{id:ana,name:'Ana',department:'IT',teams:['it','Sales']}],departments:['IT','Sales']},ws);
 assert.deepEqual(data.people[0].extraTeams,['Sales']);
 const html=renderTeamsPanel({...data,canManage:true,renderAvatar:()=>'',page:'departments'});
 assert.match(html,/Teams &amp; Job Titles/);assert.match(html,/Also in Sales/);assert.match(html,/data-action="teams-open"/);assert.match(html,/<span>Main team<\/span>/);
});
test('the number on the chat icon counts updates only, never their replies',()=>{
 const sql=read('supabase/migrations/20261231140000_cp_ws_teams_departments_14.sql');
 assert.doesNotMatch(sql,/wm_board_item_update_counts/);
 const source=[...read('supabase/migration-source-manifest.json').matchAll(/"file": "([^"]+)"/g)].map(m=>{try{return read('supabase/migrations/'+m[1]);}catch{return '';}})
  .filter(text=>/FUNCTION public\.wm_board_item_update_counts_v1/.test(text)).at(-1);
 const body=source.slice(source.lastIndexOf('FUNCTION public.wm_board_item_update_counts_v1'));
 assert.match(body.slice(0,2500),/work_board_item_updates/);assert.doesNotMatch(body.slice(0,2500),/repl(?:y|ies)/i);
});
test('row arrows follow the rows on screen, in the panel and in the modal',()=>{
 const app=read('frontend/app.js'),drawer=read('frontend/board/collaboration/ui/BoardUpdatesDrawer.tsx');
 assert.match(app,/function boardItemNeighbours[\s\S]{0,700}querySelectorAll\('\.board-table-custom tbody \[data-action="board-item-detail"\]/);
 assert.doesNotMatch(drawer,/expanded&&\(props\.item\?\.previous/);assert.match(drawer,/data-bu-step="previous"[\s\S]*data-bu-step="next"/);
});
test('the database keeps one main team, checks every change and is safe with Windows line ends',()=>{
 const sql=read('supabase/migrations/20261231140000_cp_ws_teams_departments_14.sql');
 for(const line of ['Only an Admin can do this','Only an Admin or an owner of this team can do this','This is their only team'])assert.ok(sql.includes(line),line);
 assert.equal((sql.match(/pg_get_functiondef\(fn\),E'\\r',''/g)||[]).length,2);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.apsyntra_teams_v2\(uuid\)[\s\S]*FROM PUBLIC,anon;/);
 assert.ok(sql.trimEnd().endsWith('COMMIT;'));
});
