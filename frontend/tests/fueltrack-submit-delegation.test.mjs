import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fuelTrackNewRequestPayload} from '../fueltrack-v3-new-request.js';
import {FUELTRACK_PLATE_OPTIONS,FUELTRACK_PERSON_OPTIONS} from '../fueltrack-v3-reference-options.js';

const source=readFileSync('frontend/app.js','utf8');
const start=source.indexOf("if(event.target.id==='ft3-new-request-form'){");
const end=source.indexOf("if(event.target.id==='settings-display-name-form'){",start);
assert.ok(start>=0&&end>start,'delegated submit block');
const block=source.slice(start,end);
const userId='11111111-1111-4111-8111-111111111111',workspaceId='22222222-2222-4222-8222-222222222222',boardId='33333333-3333-4333-8333-333333333333';
const firstKey='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',replacementKey='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const verified={state:'submitted',id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',revision:1};
function harness({legacy=false,invalid=false,blocked=false,fail=false,terminal=false,missing=false,storageDenied=false,clearFailed=false}={}){
 const calls=[],notices=[],cleared=[];let reset=0;
 const values={'ft3-plate':FUELTRACK_PLATE_OPTIONS[0],'ft3-owner':FUELTRACK_PERSON_OPTIONS[0],'ft3-origin':'Office','ft3-destination':'Controlled destination','ft3-odometer':'123456','ft3-distance':'42.75','ft3-purpose':invalid?'short':'Controlled mobile vehicle fuel request'};
 const label={textContent:'Submit for Approval'};
 const button={disabled:false,isConnected:true,textContent:'Submit for Approval',attributes:{},querySelector:selector=>!legacy&&selector==='[data-ft3-submit-label]'?label:null,setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];}};
 const note={textContent:''};
 const form={id:'ft3-new-request-form',querySelector(selector){if(selector==='button[type="submit"]'||(legacy&&selector==='.ft3-new-submit'))return missing?null:button;if(selector==='#ft3-new-catalog-note')return note;if(selector==='[name="ft3-fuel-mode"]:checked')return {value:'vehicle'};return selector.startsWith('#')?{value:values[selector.slice(1)]??''}:null;},reset(){reset++;}};
 const state={context:{user_id:userId,workspace_id:workspaceId},view:'board',tab:'fueltrack',fuelTrackSection:'new-request',boardId,board:{board:{workspace_id:workspaceId}},fuelTrackBackend:{snapshot:{}},fuelTrackBackendBusy:blocked,fuelTrackPendingSubmission:null};
 const auth={isSignedIn:true,userId},location={hash:''};
 const dependencies={event:{target:form,submitter:missing?null:button,preventDefault(){}},state,auth,routeSerial:1,FUELTRACK_V3_ID:boardId,db:{},fuelTrackNewRequestPayload,errorMessage:e=>e.message,toast:m=>notices.push(m),getFuelTrackSubmissionKey:()=>{if(storageDenied)throw Error('Cannot safely save recovery key');return {key:firstKey};},FuelTrackV3DomainClient:class{async submit(payload){calls.push(payload);if(fail)throw Error('Network unavailable');if(terminal)return {...verified,idempotent:true,state:'completed'};return verified;}},readFuelTrackBackendSnapshot:async()=>({snapshot:{role:'User'},personalSnapshot:terminal?{...verified,idempotent:true,state:'completed'}:verified,sharedSummaryAvailable:true}),verifyFuelTrackSubmission:(r,v)=>assert.deepEqual(r,v),FUELTRACK_REQUEST_FILTER_DEFAULTS:{},clearFuelTrackSubmissionKey:x=>{cleared.push(x.key);return !clearFailed;},fuelTrackHref:section=>'#/fueltrack/'+section,location,crypto:{randomUUID:()=>firstKey}};
 const submit=()=>new Function(...Object.keys(dependencies),block)(...Object.values(dependencies));
 return {submit,state,calls,notices,cleared,note,button,label,location,reset:()=>reset};
}
const settled=()=>new Promise(r=>setImmediate(r));
test('real delegated handler accepts the React submit control and preserves its icon label',async()=>{
 const h=harness();h.submit();assert.equal(h.state.fuelTrackBackendBusy,true);assert.equal(h.label.textContent,'Submitting…');await settled();assert.equal(h.calls.length,1);assert.equal(h.calls[0].details.odometer,123456);assert.equal(h.calls[0].details.distance,42.75);assert.equal(h.reset(),1);assert.equal(h.location.hash,'#/fueltrack/requests');assert.equal(h.state.fuelTrackBackendBusy,false);assert.equal(h.label.textContent,'Submit for Approval');assert.equal(h.button.textContent,'Submit for Approval');
});
test('legacy form still submits and recoverable failure leaves draft and visible feedback',async()=>{
 const h=harness({legacy:true,fail:true});h.submit();await settled();assert.equal(h.calls.length,1);assert.equal(h.note.textContent,'Network unavailable');assert.equal(h.button.disabled,false);assert.equal(h.reset(),0);assert.equal(h.state.fuelTrackBackendBusy,false);
});
test('invalid data, missing controls and busy guard never latch a new write',async()=>{
 const invalid=harness({invalid:true});invalid.submit();assert.match(invalid.note.textContent,/Purpose/);assert.equal(invalid.calls.length,0);assert.equal(invalid.state.fuelTrackBackendBusy,false);
 const missing=harness({missing:true});missing.submit();assert.match(missing.note.textContent,/submit control/i);assert.equal(missing.state.fuelTrackBackendBusy,false);assert.equal(missing.calls.length,0);
 const busy=harness({blocked:true});busy.submit();assert.equal(busy.calls.length,0);assert.match(busy.note.textContent,/wait/i);
});
test('terminal replay recovers the original request without a second write',async()=>{
 const h=harness({terminal:true});h.submit();await settled();assert.deepEqual(h.calls.map(c=>c.clientKey),[firstKey]);assert.deepEqual(h.cleared,[firstKey]);assert.equal(h.reset(),1);assert.match(h.notices[0],/No new request was created/);
});

test('storage denial retains draft and blocks all network writes',async()=>{
 const h=harness({storageDenied:true});h.submit();await settled();assert.equal(h.calls.length,0);assert.equal(h.reset(),0);assert.match(h.note.textContent,/safely save/);assert.equal(h.button.disabled,false);
});
test('failed recovery-key cleanup does not claim a failed server commit',async()=>{
 const h=harness({clearFailed:true});h.submit();await settled();assert.equal(h.calls.length,1);assert.equal(h.reset(),1);assert.match(h.notices[0],/submitted for approval.*could not be cleared/);
});
