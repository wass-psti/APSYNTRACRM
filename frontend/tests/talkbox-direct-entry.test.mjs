import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {retiredApplicationForRoute} from '../retired-applications.js';
import {WORK_MANAGEMENT_BOARD_IDS} from '../workspace-application-ownership.js';

const app=readFileSync('frontend/app.js','utf8');
const nativeUi=readFileSync('frontend/talkbox-ui.js','utf8');
const applicationCss=readFileSync('frontend/talkbox-application.css','utf8');

test('retired TalkBox bookmarks return to Overview instead of loading the app or its backing board',()=>{
 const start=app.indexOf('const retiredApp=');
 const end=app.indexOf("if(parts[0]==='native-application-access'||parts[0]==='role-configuration')",start);
 assert.ok(start >= 0 && end > start,'retirement guard precedes route dispatch');
 const guard=app.slice(start,end);
 assert.match(guard,/retiredApplicationForRoute\(parts\)/);
 const toolboxBoardId=WORK_MANAGEMENT_BOARD_IDS.toolbox;
 for(const parts of [
  ['talkbox'],['talkbox','issue','12'],['boards',toolboxBoardId],
  ['boards',toolboxBoardId.toUpperCase(),'talkbox','12'],
  ['boards',toolboxBoardId,'native','toolbox','12']
 ])assert.equal(retiredApplicationForRoute(parts),'TalkBox');
 assert.equal(retiredApplicationForRoute(['chatroom']),null);
 assert.equal(retiredApplicationForRoute(['boards',WORK_MANAGEMENT_BOARD_IDS.tools,'items']),null);
 assert.match(guard,/history\.replaceState\(null,'',location\.pathname\+location\.search\+routeHome\)/);
 assert.match(guard,/await onRoute\(\)/);
 assert.match(guard,/return;/);
});

test('the live shell has no TalkBox runtime imports, dispatch, state or delegated actions',()=>{
 assert.doesNotMatch(app,/from '\.\/talkbox-|import\('\.\/talkbox-/);
 assert.doesNotMatch(app,/\b(?:renderTalkBoxNativeApplication|loadTalkBox|TalkBoxNativeClient|talkBoxState)\b/);
 assert.doesNotMatch(app,/case 'tb-|state\.view==='talkbox'|state\.tab==='talkbox'|aps-talkbox-shell/);
});

test('offline TalkBox renderer retains historical controls for recovery',()=>{
 assert.match(nativeUi,/Every issue\. One clear conversation\./);
 assert.match(nativeUi,/tb-meeting-enter/);
 assert.match(nativeUi,/data-action="tb-meeting-history"/);
 assert.match(nativeUi,/data-action="tb-open"/);
 assert.match(nativeUi,/data-action="tb-post"/);
 assert.match(nativeUi,/data-action="tb-subtask-new"/);
 assert.match(nativeUi,/data-action="tb-file-upload"/);
 assert.match(nativeUi,/data-action="tb-timer-start"/);
 assert.match(nativeUi,/data-action="tb-archive"/);
 assert.match(applicationCss,/\.tb-app/);
});
