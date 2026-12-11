import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFRTNativeContextCache,reuseFRTNativeContext} from '../frt-native-context-cache.js';

const now=1_000;
const context={moduleId:'fund-released-tracker',userId:'user-1',workspaceId:'workspace-1',
 board:{id:'board-1',workspace_id:'workspace-1'},detail:{board:{workspace_id:'workspace-1'}}};
const scope={userId:'user-1',accessToken:'token-1',workspaceId:'workspace-1'};
const current={isSignedIn:true,userId:'user-1',contextUserId:'user-1',accessToken:'token-1',workspaceId:'workspace-1',
 view:'board',tab:'finance',frtStandalone:true,financeStatus:'PASS',boardId:'board-1',
 board:{id:'board-1',workspace_id:'workspace-1'}};

test('reuses the exact verified context for the same active signed Fund Tracker board',()=>{
 const cache=createFRTNativeContextCache(context,scope,now);
 assert.ok(cache);assert.equal(cache.context,context);assert.equal(cache.expiresAt,now+30_000);
 assert.equal(reuseFRTNativeContext(cache,current,now+1),context);
});

test('requires a complete, matching native application context before caching',()=>{
 assert.equal(createFRTNativeContextCache(null,scope,now),null);
 assert.equal(createFRTNativeContextCache(context,{...scope,accessToken:''},now),null);
 assert.equal(createFRTNativeContextCache(context,{...scope,workspaceId:'other'},now),null);
 assert.equal(createFRTNativeContextCache({...context,moduleId:'other'},scope,now),null);
 assert.equal(createFRTNativeContextCache({...context,userId:'other'},scope,now),null);
 assert.equal(createFRTNativeContextCache({...context,detail:{board:{workspace_id:'other'}}},scope,now),null);
});

test('does not reuse across user, token, workspace, board, route, or session changes',()=>{
 const cache=createFRTNativeContextCache(context,scope,now);
 const changed=[
  {isSignedIn:false},{userId:'other'},{contextUserId:'other'},{accessToken:'other-token'},
  {workspaceId:'other'},{view:'overview'},{tab:'items'},
  {frtStandalone:false},{financeStatus:'UNAVAILABLE'},{boardId:'other'},
  {board:{id:'other',workspace_id:'workspace-1'}},
  {board:{id:'board-1',workspace_id:'other'}}
 ];
 for(const patch of changed)assert.equal(reuseFRTNativeContext(cache,{...current,...patch},now+1),null,JSON.stringify(patch));
});

test('expires the cached native context after thirty seconds',()=>{
 const cache=createFRTNativeContextCache(context,scope,now);
 assert.equal(reuseFRTNativeContext(cache,current,now+29_999),context);
 assert.equal(reuseFRTNativeContext(cache,current,now+30_000),null);
});

test('Fund Tracker route reuses the context before issuing another native context read',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const start=source.indexOf("if(parts[0]==='fund-tracker')");
 assert.ok(start>=0,'Fund Tracker route must remain registered');
 const next=source.indexOf("if(parts[0]==='time-tracker')",start+1);
 const route=source.slice(start,next>start?next:start+8000);
 assert.ok(route.indexOf('reuseFRTNativeContext(')>=0);
 assert.ok(route.indexOf('reuseFRTNativeContext(')<route.indexOf("db.nativeApplicationBoardContext('fund-released-tracker')"));
 assert.match(route,/frtNativeContextCache=createFRTNativeContextCache/);
 assert.ok(route.indexOf('const fundTrackerContextScope=')<route.indexOf("db.nativeApplicationBoardContext('fund-released-tracker')"));
 assert.ok(route.includes('auth.accessToken===fundTrackerContextScope.accessToken'));
 assert.ok(route.includes('state.context?.user_id===fundTrackerContextScope.userId'));
});
