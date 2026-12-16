import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {
 stationOptionsFor, findStationOption,
 stationSelectOptions, registryFallbackNote, stationLocationFor, parseReporterStationRegistry
} from '../fueltrans/station-select27.js';

const registry = {
 stations: [
  {network: 'UNIOIL', siteId: '1013C', name: 'UNIOIL AIRPORT ROAD'},
  {network: 'UNIOIL', siteId: '1002A', name: 'UNIOIL MALABON'},
  {network: 'ARAMCO', siteId: '1071B', name: 'ARAMCO MARCELO GREEN'},
  {network: 'PETRON', siteId: 'P-900', name: 'PETRON EDSA'}
 ]
};

test('options are scoped to the selected client and sorted by site ID', () => {
 const unioil = stationOptionsFor(registry, 'UNIOIL');
 assert.deepEqual(unioil.map(o => o.siteId), ['1002A', '1013C']);
 assert.equal(unioil[0].name, 'UNIOIL MALABON');
 assert.deepEqual(stationOptionsFor(registry, 'ARAMCO').map(o => o.siteId), ['1071B']);
 assert.ok(Object.isFrozen(unioil));
});

test('a station from another network is never offered', () => {
 const petron = stationOptionsFor(registry, 'PETRON');
 assert.equal(petron.length, 1);
 assert.equal(findStationOption(petron, '1013C'), null);
});

test('an unknown or missing client yields no options', () => {
 assert.deepEqual(stationOptionsFor(registry, 'SHELL'), []);
 assert.deepEqual(stationOptionsFor(registry, ''), []);
 assert.deepEqual(stationOptionsFor(null, 'UNIOIL'), []);
});

test('entries that could not pass ticket validation are dropped', () => {
 const bad = {stations: [
  {network: 'UNIOIL', siteId: 'AB', name: 'Too short an ID'},
  {network: 'UNIOIL', siteId: 'VALID1', name: 'XY'},
  {network: 'UNIOIL', siteId: 'VALID2', name: 'Acceptable Station'}
 ]};
 assert.deepEqual(stationOptionsFor(bad, 'UNIOIL').map(o => o.siteId), ['VALID2']);
});

test('duplicate site IDs collapse case-insensitively, first wins', () => {
 const dupes = {stations: [
  {network: 'UNIOIL', siteId: '1013C', name: 'First Recorded'},
  {network: 'UNIOIL', siteId: '1013c', name: 'Second Recorded'}
 ]};
 const options = stationOptionsFor(dupes, 'UNIOIL');
 assert.equal(options.length, 1);
 assert.equal(options[0].name, 'First Recorded');
});

test('lookup matches a site ID case-insensitively and ignores surrounding space', () => {
 const options = stationOptionsFor(registry, 'UNIOIL');
 assert.equal(findStationOption(options, ' 1013c ').name, 'UNIOIL AIRPORT ROAD');
 assert.equal(findStationOption(options, 'nope'), null);
 assert.equal(findStationOption(options, ''), null);
});

// CP-FT-CREATE-33: a ticket may only name a station Station Manager holds.
test('an empty registry offers no way to invent a station', () => {
 const html = stationSelectOptions([]);
 assert.match(html, /value="" selected/);
 assert.equal((html.match(/<option/g) || []).length, 1);
 assert.doesNotMatch(html, /manually|not listed/i);
});

test('select markup escapes station names and offers registry stations only', () => {
 const html = stationSelectOptions([{siteId: 'X01', name: 'Quote " & <script>'}], 'X01');
 assert.ok(html.includes('&quot; &amp; &lt;script&gt;'));
 assert.ok(!html.includes('<script>'));
 assert.equal((html.match(/<option/g) || []).length, 2);
 assert.doesNotMatch(html, /manually|not listed/i);
 assert.ok(html.includes('<option value="X01" selected>'));
});

test('an unselectable stored value does not pre-select a station', () => {
 const html = stationSelectOptions([{siteId: 'X01', name: 'Station One'}], 'GONE');
 assert.ok(html.includes('<option value="" >') || html.includes('<option value="" selected>'));
 assert.ok(!html.includes('<option value="X01" selected>'));
});

test('fallback wording distinguishes a missing migration, a refusal and a network fault', () => {
 assert.match(registryFallbackNote({code: 'PGRST202'}), /not installed/i);
 assert.match(registryFallbackNote({message: 'Could not find the function in the schema cache'}), /not installed/i);
 assert.match(registryFallbackNote({code: '42501'}), /role cannot read/i);
 assert.match(registryFallbackNote({status: 403, message: 'not permitted'}), /role cannot read/i);
 assert.match(registryFallbackNote({message: 'Failed to fetch'}), /could not be reached/i);
});

test('each blocking message says who can fix it, never how to work around it', () => {
 for (const e of [{code: 'PGRST202'}, {code: '42501'}, {message: 'Failed to fetch'}]) {
  assert.doesNotMatch(registryFallbackNote(e), /manually|not listed/i);
 }
});

test('the location panel describes the chosen station, and nothing when none is chosen', () => {
 const loc = stationLocationFor(registry, 'UNIOIL', '1013C');
 assert.deepEqual({...loc}, {network: 'UNIOIL', siteId: '1013C', name: 'UNIOIL AIRPORT ROAD'});
 assert.ok(Object.isFrozen(loc));
 assert.equal(stationLocationFor(registry, 'UNIOIL', ''), null);
 assert.equal(stationLocationFor(registry, 'UNIOIL', 'GONE'), null);
 // A station belonging to another client is never described under this one.
 assert.equal(stationLocationFor(registry, 'PETRON', '1013C'), null);
 assert.equal(stationLocationFor(null, 'UNIOIL', '1013C'), null);
});

test('reporter station projection rejects mismatched workspace or network and retains only ticket fields',()=>{
 const payload={contract:'fueltrans-ticket-stations-v1',workspaceId:'ws',clientCode:'UNIOIL',
  stations:[{siteId:'U01',name:'Unioil Site',anydeskPassword:'never project',deployment:{}}]};
 const registry=parseReporterStationRegistry(payload,'ws','UNIOIL');
 assert.deepEqual(registry.stations,[{network:'UNIOIL',siteId:'U01',name:'Unioil Site'}]);
 assert.deepEqual(stationOptionsFor(registry,'ARAMCO'),[]);
 assert.throws(()=>parseReporterStationRegistry(payload,'other','UNIOIL'),/Invalid signed/);
 assert.throws(()=>parseReporterStationRegistry(payload,'ws','ARAMCO'),/Invalid signed/);
 assert.throws(()=>parseReporterStationRegistry({...payload,stations:[{siteId:'<BAD>',name:'Invalid'}]},'ws','UNIOIL'),/Invalid station/);
});

test('the real ticket picker gives reporters a registry selection without calling Station Manager',async()=>{
 const app=readFileSync(new URL('../fueltrans/app.js', import.meta.url),'utf8');
 const start=app.indexOf('function bindStationPicker27('), end=app.indexOf('// CP-FT-NOTIFY-29',start);
 const calls=[],callbacks={};let markup='';
 const select={value:'',options:[{textContent:''}],disabled:true,
   set innerHTML(value){markup=value;},
   addEventListener(type,handler){callbacks[type]=handler;}};
 const name={value:'',dispatchEvent(){}};
 const note={hidden:true,textContent:'',setAttribute(){}};
 const panel={hidden:true,innerHTML:''};
 const manual={hidden:true,disabled:true,value:''};
 const elements={'[data-station-select]':select,'[data-station-name]':name,'[data-station-note]':note,'[data-station-location]':panel,'[data-station-manual]':manual};
 const scope={form:{querySelector:selector=>elements[selector],isConnected:true},
  member:{role:'unioil',workspace_id:'ws'},state:{active:{workspace_id:'ws'}},
  clientForMembership:()=> 'UNIOIL',STATION_ROLES01:['admin'],
  stationOptionsFor,findStationOption,stationSelectOptions,registryFallbackNote,stationLocationFor,parseReporterStationRegistry,
  renderStationLocation:location=>location?.name??'',Event,setTimeout,
  callStationRpc:async(name,args)=>{calls.push([name,args.p_workspace_id]);return {
   contract:'fueltrans-ticket-stations-v1',workspaceId:'ws',clientCode:'UNIOIL',
   stations:[{siteId:'U01',name:'Unioil Site'}]};
  }
 };
 runInNewContext(app.slice(start,end)+'\nbindStationPicker27(form,member,()=>\"UNIOIL\");',scope);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,[['fueltrans_ticket_station_options_v1','ws']]);
 assert.equal(select.disabled,false);
 assert.equal(manual.hidden,true);
 assert.equal(name.readOnly,true);
 assert.match(markup,/<option value="U01"/);
 select.value='U01';callbacks.change();
 assert.equal(name.value,'Unioil Site');assert.equal(panel.hidden,false);
 // An unavailable RPC during staged rollout keeps the released emergency path.
 scope.callStationRpc=async()=>{throw Object.assign(new Error('Not installed'),{code:'PGRST202'});};
 scope.setTimeout=()=>0;
 runInNewContext(app.slice(start,end)+'\nbindStationPicker27(form,member,()=>"UNIOIL");',scope);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(manual.hidden,false);
 assert.equal(manual.disabled,false);
 assert.equal(select.hidden,true);
 // An authorization or malformed-response error does not unlock fallback.
 scope.callStationRpc=async()=>{throw Object.assign(new Error('Permission denied'),{status:403});};
 runInNewContext(app.slice(start,end)+'\nbindStationPicker27(form,member,()=>"UNIOIL");',scope);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(manual.hidden,true);
 assert.equal(select.disabled,true);
});

test('real station transport allows the new reporter RPC only as a signed same-workspace GET',async()=>{
 const {callStationRpc,connectFuelTrans}=await import('../fueltrans/supabase-client.js');
 const workspaceId='11111111-1111-4111-8111-111111111111',userId='22222222-2222-4222-8222-222222222222';
 const context={workspaceId,userId,boardId:'33333333-3333-4333-8333-333333333333',isCurrent:()=>true,
  auth:{getVerifiedUser:async()=>({id:userId}),token:async()=> 'test-token'},
  api:{context:async()=>({user_id:userId,workspace_id:workspaceId}),
   board:async()=>({board:{workspace_id:workspaceId,name:'FuelTrans Standalone'}}),
   allowed:async(_,required)=>required==='view',rpc:async()=>true}};
 const disconnect=connectFuelTrans(context),originalFetch=globalThis.fetch,requests=[];
 globalThis.fetch=async(url,options)=>{
  requests.push([new URL(url),options]);
  return new Response(JSON.stringify({contract:'fueltrans-ticket-stations-v1',workspaceId,clientCode:'UNIOIL',stations:[]}),{headers:{'content-type':'application/json'}});
 };
 try{
  const data=await callStationRpc('fueltrans_ticket_station_options_v1',{p_workspace_id:workspaceId});
  assert.equal(data.contract,'fueltrans-ticket-stations-v1');
  assert.equal(requests[0][0].pathname,'/rest/v1/rpc/fueltrans_ticket_station_options_v1');
  assert.equal(requests[0][0].searchParams.get('p_workspace_id'),workspaceId);
  assert.equal(requests[0][1].method,'GET');
  assert.equal(requests[0][1].headers.Authorization,'Bearer test-token');
  await assert.rejects(callStationRpc('fueltrans_ticket_station_options_v1',{p_workspace_id:userId}),/workspace does not match/);
  await assert.rejects(callStationRpc('fueltrans_ticket_station_options_v1',{p_workspace_id:workspaceId,p_client:'ARAMCO'}),/Unexpected station request/);
  assert.equal(requests.length,1);
 }finally{globalThis.fetch=originalFetch;disconnect();}
});
