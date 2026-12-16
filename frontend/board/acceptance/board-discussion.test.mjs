import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBoardDiscussion} from '../presentation/board-discussion.js';
import {renderBoardOptions} from '../presentation/board-options.js';
test('Discussion opens through the board options local handler',()=>assert.match(renderBoardOptions(),/data-mb-option-local="discussion"/));
test('discussion shows required controls and omits excluded actions',()=>{const html=renderBoardDiscussion('Test board');for(const label of ['Board Discussion','Test board','Update via email','Mention','Add file','Add emoji','Format','Bold','Italic','Underline','Strikethrough','Text color','Size','Numbers','Bullets','Table','Link','Align','Line'])assert.ok(html.includes(label),label);assert.doesNotMatch(html,/Give feedback|data-disc-command="pencil"/);assert.match(html,/mb-disc-format" hidden/);});
test('empty draft starts disabled and preview is explicitly local',()=>{const html=renderBoardDiscussion('Board');for(const action of ['post'])assert.match(html,new RegExp(`(?:data-disc-command="${action}"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-disc-command="${action}")`));assert.match(html,/will not be posted or saved/);});
test('board title is escaped',()=>{assert.doesNotMatch(renderBoardDiscussion('<img src=x onerror=alert(1)>'),/<img src=x/);});

test('draft menus are enabled; empty preview action starts unavailable',()=>{const html=renderBoardDiscussion('Board');for(const action of ['mention','file','schedule']){assert.match(html,new RegExp(`data-disc-command="${action}"`));assert.doesNotMatch(html,new RegExp(`data-disc-command="${action}"[^>]*aria-disabled="true"`));}assert.match(html,/mb-disc-picker" hidden/);});

test('discussion previews are clearly distinguished from server posts',()=>{const html=renderBoardDiscussion('Board');assert.match(html,/Local preview only/);assert.match(html,/updates, replies and reminders are not sent or saved/);assert.match(html,/aria-label="Local discussion previews"/);assert.match(html,/Create local preview \(not published\)/);});

import {discussionScheduleLimit,parseDiscussionDateTime,validDiscussionSchedule} from '../presentation/board-discussion.js';
test('schedule limit is two calendar months with end-of-month clamping',()=>{
 const now=new Date(2026,11,31,10,30);const limit=discussionScheduleLimit(now);assert.equal(limit.getFullYear(),2027);assert.equal(limit.getMonth(),1);assert.equal(limit.getDate(),28);assert.equal(limit.getHours(),23);
 assert.equal(validDiscussionSchedule(new Date(2027,1,28,23,59),now),true);assert.equal(validDiscussionSchedule(new Date(2027,2,1),now),false);assert.equal(validDiscussionSchedule(now,now),false);
});
test('typed date and time reject impossible dates and invalid clock values',()=>{
 for(const [d,t] of [['02/30/2026','01:00AM'],['11/28/2026','13:00PM'],['11/28/2026','01:60AM'],['11/28/2026','01:00'],['11/28','01:00AM']])assert.equal(parseDiscussionDateTime(d,t),null);
 assert.equal(parseDiscussionDateTime('11/28/2026','12:00AM').getHours(),0);assert.equal(parseDiscussionDateTime('11/28/2026','12:00PM').getHours(),12);assert.equal(parseDiscussionDateTime('11/28/2026','01:00PM').getHours(),13);
});
test('reminders retain their independent future-time validation',()=>{const now=new Date(2026,10,28);assert.equal(validDiscussionSchedule(new Date(2027,5,1),now,true),true);assert.equal(validDiscussionSchedule(new Date(2026,10,27),now,true),false);});

import {DISCUSSION_EMOJI_DATA} from "../presentation/discussion-emoji-data.js";
test("email opens setup preview rather than disabled trigger",()=>assert.doesNotMatch(renderBoardDiscussion("Board"),/data-disc-command="email"[^>]*aria-disabled="true"/));
test("expanded emoji catalog contains names, shortcuts and supported tones",()=>{assert.equal(DISCUSSION_EMOJI_DATA.people.length,505);assert.equal(DISCUSSION_EMOJI_DATA.animals.length,140);assert.equal(DISCUSSION_EMOJI_DATA.people.find(x=>x[0]==="😛")[3],":p :-p :b :-b");assert.equal(DISCUSSION_EMOJI_DATA.people.find(x=>x[0]==="👍")[4]["🏽"],"👍🏽");});

test('food, activity and travel catalogs contain reference sequences and names',()=>{
 const examples={food:['🍇','🥑','🌮','🍱','🧊','🏺'],activity:['🎃','🎆','🏆','🥎','🎮','🧶'],travel:['🌍','🧭','🏗️','🚄','🛺','🕛','🪐','🌈','❄️']};
 for(const [key,expected] of Object.entries(examples)){
  const entries=DISCUSSION_EMOJI_DATA[key];
  assert.equal(entries.length,{food:129,activity:84,travel:215}[key]);
  assert.equal(new Set(entries.map(x=>x[0].replace(/\uFE0F/g,''))).size,entries.length);
  for(const e of expected)assert.ok(entries.some(x=>x[0]===e),key+': '+e);
  for(const entry of entries){assert.equal(entry.length,5);assert.ok(entry[1].trim());assert.equal(typeof entry[2],'string');assert.equal(typeof entry[3],'string');}
 }
});

test('objects, symbols and flags use the expanded metadata catalog',()=>{
 const examples={objects:['👓','🥽','🦺','💻','📎','🧰','🧯','🗿'],symbols:['🏧','♿','⚠️','➡️','✅','🔟','🔲'],flags:['🏁','🎌','🇦🇨','🇨🇳','🇩🇪','🇪🇸','🇦🇪','🇱🇨','🇵🇭','🇿🇼']};
 for(const [key,expected] of Object.entries(examples)){
  const entries=DISCUSSION_EMOJI_DATA[key];
  assert.equal(entries.length,{objects:250,symbols:220,flags:269}[key]);
  assert.equal(new Set(entries.map(x=>x[0].replace(/\uFE0F/g,''))).size,entries.length);
  for(const e of expected)assert.ok(entries.some(x=>x[0]===e),key+': '+e);
  for(const entry of entries){assert.equal(entry.length,5);assert.ok(entry[1].trim());assert.equal(typeof entry[2],'string');assert.equal(typeof entry[3],'string');}
 }
 assert.match(DISCUSSION_EMOJI_DATA.flags.find(x=>x[0]==='🇵🇭')[2],/\bPH\b/);
 assert.equal(Object.values(DISCUSSION_EMOJI_DATA).flat().length,1812);
});


test('final reference flag codes are present and ordered without losing any catalog entries',()=>{
 const flags=DISCUSSION_EMOJI_DATA.flags;
 const codes=flags.filter(x=>/^\p{Regional_Indicator}{2}$/u.test(x[0])).map(x=>Array.from(x[0],c=>String.fromCharCode(c.codePointAt(0)-0x1f1e6+65)).join(''));
 const reference='KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TA TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW FR GB IT JP KR RU US'.split(' ');
 let previous=-1;for(const code of reference){const i=codes.indexOf(code);assert.ok(i>previous,code);previous=i;}
 assert.equal(flags.length,269);assert.equal(new Set(flags.map(x=>x[0])).size,269);
});
