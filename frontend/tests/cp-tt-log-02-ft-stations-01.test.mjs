// CP-TT-LOG-02 + CP-FT-STATIONS-01 regression contract:
// TimeTracker profile pictures, Today default, view-without-select, filter slot;
// FuelTrans inline navigation, logos and the Station Manager registry.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {TT_LOG_DEFAULT_FILTERS,TT_LOG_INITIAL_FILTERS} from '../time-tracker-log.js';
import {setMemberAvatars,memberAvatarContent,memberAvatarPath,parseMemberAvatars,memberAvatarUserId} from '../member-avatars.js';
import {DEFAULT_DEPLOYMENT_VARIABLES,normalizeDeploymentVariables,deploymentProgress,parseStationRegistry,filterStations,
 validateStationHeader,validateAnyDesk,validateDocumentLink,validateDocumentFile,anydeskHref,variableKey,renderStationList,renderStationDetail,
 STATION_DOCUMENT_MAX_BYTES} from '../fueltrans/station-manager01.js';

const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const ws='11111111-1111-4111-8111-111111111111';
const user='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

test('Log opens on Today; other entry points keep the full default', async()=>{
 assert.equal(TT_LOG_INITIAL_FILTERS.view,'today');
 assert.equal(TT_LOG_DEFAULT_FILTERS.view==='today',false);
 assert.ok(Object.isFrozen(TT_LOG_INITIAL_FILTERS));
 const app=await read('../app.js');
 assert.doesNotMatch(app,/ttLogFilters=\{\.\.\.TT_LOG_DEFAULT_FILTERS\}/,'every Log reset starts on Today');
 assert.match(app,/\{\.\.\.TT_LOG_DEFAULT_FILTERS,view:'all',employeeId:member\.id\}/,'employee drill-down still shows all sessions');
});

test('member avatars: photo when known, initials otherwise, never another workspace', ()=>{
 const path=`${user}/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.webp`;
 const parsed=parseMemberAvatars({contract:'apsyntra-member-avatars-v1',workspaceId:ws,avatars:[{userId:user,avatarPath:path},{userId:'nope',avatarPath:'x'}]},ws);
 setMemberAvatars(parsed);
 assert.equal(memberAvatarPath(`cloud:${user}`),path);
 assert.equal(memberAvatarUserId(`cloud:${user}`),user);
 const markup=memberAvatarContent('QA',user);
 assert.match(markup,/<img[^>]+data-avatar-path="[^"]+"/);
 assert.match(markup,/QA/,'initials stay as the fallback');
 assert.equal(memberAvatarContent('<b>',null),'&lt;b&gt;');
 setMemberAvatars(null);
 assert.equal(memberAvatarContent('QA',user),'QA');
 assert.equal(parseMemberAvatars({contract:'apsyntra-member-avatars-v1',workspaceId:'other',avatars:[]},ws),null,'another workspace fails closed');
});

test('TimeTracker surfaces use member pictures and Log keeps view separate from select', async()=>{
 for(const file of ['../time-tracker-log.js','../time-tracker-overview.js','../time-tracker-overtime.js','../time-tracker-reference-pages.js','../time-tracker-team.js','../time-tracker-record-management.js','../apps/TimeTracker/time-tracker-application.js'])
  assert.match(await read(file),/memberAvatarContent\(/,`${file} renders member pictures`);
 const log=await read('../time-tracker-log.js');
 assert.match(log,/tt-log-filter-slot/,'filter sits on the right of the stats row');
 assert.match(log,/data-aps-search-native/,'search keeps its own icon spacing');
 assert.match(log,/Offsite work note/);
 assert.match(log,/Edit log/);assert.match(log,/Delete log/);
 assert.doesNotMatch(log,/Remove selection|Edit record|Delete record/i);
 const app=await read('../app.js');
 const open=app.slice(app.indexOf("case 'tt-log-open-detail'"),app.indexOf("case 'tt-log-open-detail'")+400);
 assert.doesNotMatch(open,/ttLogSelectedIds/,'opening details never selects');
 assert.doesNotMatch(app,/tt-log-detail-toggle-select/);
});

test('member avatar RPC is workspace-scoped and registered', async()=>{
 const sql=await read('../../supabase/migrations/20261205090000_cp_tt_avatars_01_workspace_member_avatars.sql');
 assert.match(sql,/security definer/i);assert.match(sql,/set search_path\s*=\s*''/i);
 assert.match(sql,/revoke all on function[^;]+from anon;/i);assert.match(sql,/grant execute on function[^;]+to authenticated;/i);
 const manifest=JSON.parse(await read('../../supabase/migration-source-manifest.json'));
 for(const file of ['20261205090000_cp_tt_avatars_01_workspace_member_avatars.sql','20261205093000_cp_ft_stations_01_station_manager.sql'])
  assert.ok(manifest.forward_migrations.some(m=>m.file===file),`${file} registered`);
});

test('FuelTrans navigation keeps the shell; splash only on first load', async()=>{
 const app=await read('../fueltrans/app.js');
 const skeleton=app.slice(app.indexOf('function skeleton('),app.indexOf('async function go('));
 assert.match(skeleton,/\.ft-application #main-content/);
 assert.match(skeleton,/ft-inline-loading01/);
 assert.match(skeleton,/renderBoardLoading/,'first load still shows the loader');
 assert.match(app,/viewCache01\.clear\(\)/,'cache is cleared on dispose');
});

test('FuelTrans brand: Fueltrans logo in the sidebar, Watchdog logo and page name in the top bar', async()=>{
 const app=await read('../fueltrans/app.js');
 assert.match(app,/assets\/brand\/fueltrans-logo\.webp/);
 assert.match(app,/assets\/brand\/watchdog-automation-logo\.webp/);
 assert.match(app,/class="ft-brand-logo"/);assert.match(app,/class="ft-toolbar-logo"/);
 assert.match(app,/<small>Watchdog Automation<\/small><strong class="ft-toolbar-title">/);
 assert.match(app,/\['station-history','Station Manager','▣'\]/);
 assert.doesNotMatch(app,/Recorded Stations/);
 for(const file of ['fueltrans-logo.webp','watchdog-automation-logo.webp']){
  const bytes=await readFile(new URL(`../fueltrans/assets/brand/${file}`,import.meta.url));
  assert.equal(bytes.subarray(8,12).toString(),'WEBP');assert.ok(bytes.length<20000,'logo stays small');
 }
});

test('deployment catalogue matches the original: 8 categories, 51 details', ()=>{
 assert.deepEqual(DEFAULT_DEPLOYMENT_VARIABLES.map(c=>[c.label,c.fields.length]),[
  ['Core Hardware',7],['Site Details',3],['FCC / Dispenser',10],['POS Receipt / Business',3],['Site Contact',5],
  ['Lubes / Discounts & Promos',7],['Operational / User Creation',6],['Hardware Allocation',10]]);
 const keys=DEFAULT_DEPLOYMENT_VARIABLES.flatMap(c=>c.fields.map(f=>f.key));
 assert.equal(new Set(keys).size,51);
 assert.equal(normalizeDeploymentVariables(null),DEFAULT_DEPLOYMENT_VARIABLES);
 assert.equal(normalizeDeploymentVariables([{key:'a',label:'A',fields:[{key:'x',label:'X'},{key:'x',label:'Y'}]}]),DEFAULT_DEPLOYMENT_VARIABLES,'duplicate keys fall back');
 const custom=normalizeDeploymentVariables([{key:'a',label:'A',fields:[{key:'x',label:'X'}]}]);
 assert.equal(custom[0].fields[0].label,'X');
 const taken=new Set(['opening_date']);
 assert.equal(variableKey('Opening Date',taken),'opening_date_2');
 assert.equal(variableKey('2nd shift',new Set()),'d_2nd_shift');
});

const registry=(over={})=>({contract:'fueltrans-stations-v1',workspaceId:ws,canEdit:true,canRevealSecrets:true,variables:null,variablesRevision:0,stations:[
 {id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',workspaceId:ws,network:'UNIOIL',siteId:'1010B',name:'FB HARRISON',anydeskPos:'174 742 6055',anydeskBos:'129 010 9200',hasPassword:true,deployment:{no_of_slaves:'2',business_name:'Harrison <Fuels>'},hasPtu:false,revision:3,documents:[]},
 {id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',workspaceId:ws,network:'ARAMCO',siteId:'2061',name:'MARCELO GREEN',anydeskPos:null,anydeskBos:null,hasPassword:false,deployment:{},hasPtu:true,revision:1,documents:[{id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',kind:'permit',name:'PTU.pdf',mime:'application/pdf',sizeBytes:2048,isLink:false}]}],...over});

test('station registry parsing is strict and never accepts passwords in list data', ()=>{
 const r=parseStationRegistry(registry(),ws);
 assert.equal(r.stations.length,2);
 assert.equal(deploymentProgress(r.stations[0],r.variables).recorded,2);
 assert.equal(deploymentProgress(r.stations[0],r.variables).total,51);
 assert.throws(()=>parseStationRegistry(registry({workspaceId:'other'}),ws));
 const leaked=registry();leaked.stations[0].password='x';
 assert.throws(()=>parseStationRegistry(leaked,ws),/password/);
 const bad=registry();bad.stations[0].network='SHELL';
 assert.throws(()=>parseStationRegistry(bad,ws));
 assert.equal(parseStationRegistry(registry({stations:[]}),ws).stations.length,0,'empty registry is valid: nothing seeded');
});

test('search, network filter and validation', ()=>{
 const {stations}=parseStationRegistry(registry(),ws);
 assert.equal(filterStations(stations,{search:'1010'}).length,1);
 assert.equal(filterStations(stations,{search:'marcelo'}).length,1);
 assert.equal(filterStations(stations,{search:'1747426'}).length,1,'AnyDesk digits without spaces');
 assert.equal(filterStations(stations,{network:'PETRON'}).length,0);
 assert.deepEqual(validateStationHeader({siteId:'1010B',network:'UNIOIL',name:'X'}),[]);
 assert.equal(validateStationHeader({siteId:'<x>',network:'SHELL',name:''}).length,3);
 assert.deepEqual(validateAnyDesk({anydeskPos:'174 742 6055',anydeskBos:'alias@ad'}),[]);
 assert.equal(validateAnyDesk({anydeskPos:'<script>'}).length,1);
 assert.equal(validateDocumentLink('https://files.example/p.pdf'),'');
 assert.notEqual(validateDocumentLink('javascript:alert(1)'),'');
 assert.notEqual(validateDocumentLink('http://insecure.example/p.pdf'),'');
 assert.equal(validateDocumentFile({type:'application/pdf',size:1000}),'');
 assert.notEqual(validateDocumentFile({type:'application/pdf',size:STATION_DOCUMENT_MAX_BYTES+1}),'');
 assert.notEqual(validateDocumentFile({type:'text/html',size:10}),'');
 assert.equal(anydeskHref('174 742 6055'),'anydesk:1747426055');
 assert.equal(anydeskHref('javascript:x'),'');
});

test('list and detail markup mirror the original portal and escape data', ()=>{
 const r=parseStationRegistry(registry(),ws);
 const ui={view:'list',network:'all',search:'',editing:null,tab:'anydesk'};
 const list=renderStationList(r,ui,{h});
 assert.match(list,/L1 \/ L2 \/ CALL CENTER &amp; ADMIN CONFIDENTIAL/);
 assert.match(list,/Station <strong>Manager<\/strong>/);
 assert.match(list,/Add Station/);assert.match(list,/Manage Deployment Variables/);
 for(const head of ['Site ID','Station','AnyDesk — POS','AnyDesk — BOS','Password','Deployment'])assert.ok(list.includes(`>${head}</th>`),head);
 assert.match(list,/UNIOIL FB HARRISON/);assert.match(list,/2\/51 recorded/);assert.match(list,/Not recorded/);
 assert.doesNotMatch(list,/<input(?![^>]*\b(id|name)=)/,'every input is identified');
 const readOnly=renderStationList(parseStationRegistry(registry({canEdit:false,canRevealSecrets:false}),ws),ui,{h});
 assert.doesNotMatch(readOnly,/Add Station|Manage Deployment Variables|data-sm="reveal"/);
 assert.match(readOnly,/Restricted/);
 const detail=id=>tab=>editing=>renderStationDetail(r,{...ui,view:'detail',id,tab,editing,category:'pos_receipt_business'},{h});
 const a=detail(r.stations[0].id);
 assert.match(a('anydesk')(null),/TECHNICAL TEAMS CONFIDENTIAL[\s\S]*UNIOIL FB HARRISON[\s\S]*No permit[\s\S]*2\/51 recorded[\s\S]*Smart Scan[\s\S]*Edit Station/);
 assert.match(a('anydesk')(null),/AnyDesk Access[\s\S]*Deployment Tracker[\s\S]*Permit to Use/);
 assert.match(a('anydesk')('anydesk'),/Remove station/);
 assert.doesNotMatch(a('anydesk')('anydesk'),/value="[^"]*Pa55/,'password never prefilled');
 const dep=a('deployment')(null);
 assert.match(dep,/2 of 51 details recorded/);assert.match(dep,/Harrison &lt;Fuels&gt;/);
 assert.match(dep,/Deployment profile soft copies \(0\)/);
 assert.match(a('permit')('permit'),/Station has a Permit to Use \(PTU\)[\s\S]*Upload permit \(PDF or image\)[\s\S]*\.\.\.or paste a PDF \/ image link[\s\S]*PDFs up to 1\.5 MB or images\. Larger files: paste a link\./);
 assert.match(detail(r.stations[1].id)('permit')(null),/Permit documents \(1\)[\s\S]*PTU\.pdf/);
});

test('station migration: private tables, role gates, audited reveal, no seed rows', async()=>{
 const sql=await read('../../supabase/migrations/20261205093000_cp_ft_stations_01_station_manager.sql');
 assert.match(sql,/create table if not exists private\.fueltrans_stations/);
 assert.match(sql,/revoke all on private\.fueltrans_stations, private\.fueltrans_station_documents,\s*private\.fueltrans_station_settings from public, anon, authenticated/);
 assert.match(sql,/'station_secret_viewed'/);
 assert.match(sql,/p_need = 'write' and v_role = 'admin'/);
 assert.doesNotMatch(sql,/insert into private\.fueltrans_stations[^;]*values \('/i,'no seeded stations');
 const json=sql.slice(sql.indexOf('fueltrans_station_json'),sql.indexOf('-- Full registry'));
 assert.doesNotMatch(json,/'password'/,'registry payload has no password');
 const client=await read('../fueltrans/supabase-client.js');
 assert.match(client,/STATION_RPC01/);assert.match(client,/Unexpected station request\./,'only allow-listed functions and parameters');
});
