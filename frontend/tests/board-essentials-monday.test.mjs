/** Revision 144: monday.com parity for the Essential columns. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseTypedDate,peopleRoster,personAvatar} from '../board/presentation/essential-pickers.js';
import {groupColumnSummaryMarkup} from '../board/inline/inline-items.js';
import {syncEssentialColumnsTheme} from '../board/presentation/team-board-theme.js';
import {newStatusConfig} from '../board/presentation/status-picker.js';

const uuid=n=>'11111111-0000-4000-8000-'+String(n).padStart(12,'0');

test('the date field accepts what it shows (MM/DD/YYYY) and ISO, and rejects impossible days',()=>{
 assert.equal(parseTypedDate('12/24/2026'),'2026-12-24');
 assert.equal(parseTypedDate('1/5/2027'),'2027-01-05');
 assert.equal(parseTypedDate('2026-02-28'),'2026-02-28');
 assert.equal(parseTypedDate('02/29/2026'),null);
 assert.equal(parseTypedDate('13/01/2026'),null);
 assert.equal(parseTypedDate('tomorrow'),null);
});

test('People offers only the board\'s invited members, once each, with their board role',()=>{
 const roster=peopleRoster([
  {user_id:uuid(2),display_name:'Zed',role:'viewer'},
  {user_id:uuid(1),display_name:'Amy',role:'owner',email:'amy@example.invalid'},
  {user_id:uuid(1),display_name:'Amy again',role:'owner'},
  {display_name:'No id'}]);
 assert.deepEqual(roster.map(p=>[p.name,p.role]),[['Amy','Board owner'],['Zed','Viewer']]);
});

test('avatars use the member\'s profile picture content when given, else escaped initials',()=>{
 const person={id:uuid(1),name:'Amy Lee'};
 assert.match(personAvatar(person),/>AL<\/span>$/);
 assert.doesNotMatch(personAvatar({id:uuid(3),name:'<img src=x>'}),/<img/);
 const withPhoto=personAvatar(person,(initials,id)=>'<img data-avatar-user-id="'+id+'">'+initials);
 assert.match(withPhoto,/data-avatar-user-id="11111111-0000-4000-8000-000000000001"/);
});

test('group footers: Status as a colour bar that adds to 100%, Numbers with its function name',()=>{
 const status={id:uuid(10),data_type:'status',config:newStatusConfig()};
 const number={id:uuid(11),data_type:'number',config:{}};
 const items=[1,2,3].map(n=>({id:uuid(n)}));
 const detail={columns:[status,number],values:[
  {item_id:uuid(1),column_id:status.id,value:'done'},
  {item_id:uuid(2),column_id:status.id,value:'blocked'},
  {item_id:uuid(1),column_id:number.id,value:43.5},
  {item_id:uuid(2),column_id:number.id,value:12.2}]};
 const markup=groupColumnSummaryMarkup({items,detail,columns:[{key:'col:'+status.id},{key:'col:'+number.id}]});
 const shares=[...markup['col:'+status.id].matchAll(/data-mb144-share="(\d+)"/g)].map(m=>Number(m[1]));
 assert.equal(shares.reduce((a,b)=>a+b,0),100);
 assert.match(markup['col:'+status.id],/data-mb140-paint="#00c875"/);
 assert.match(markup['col:'+status.id],/aria-label="All labels: Done 1\/3, Stuck 1\/3, Empty 1\/3\. Change summary"/);
 assert.equal(markup['col:'+number.id],'<span class="mb144-number-summary"><strong>55.7</strong><small>sum</small></span>');
 assert.deepEqual(groupColumnSummaryMarkup({items:[],detail,columns:[{key:'col:'+status.id}]}),{});
});

test('the Essential stylesheets load with the board skin and leave with it',()=>{
 const links=[];
 const doc={head:{
  querySelector:selector=>links.find(link=>selector.includes('"'+link.dataset.apsBoardEssentials+'"'))||null,
  append:link=>links.push(link)},
  createElement:()=>{const link={dataset:{},remove(){links.splice(links.indexOf(link),1);}};return link;}};
 syncEssentialColumnsTheme(true,doc);
 syncEssentialColumnsTheme(true,doc);
 assert.deepEqual(links.map(l=>l.href.split('/').pop()),['essential-columns.css?v=144','essential-monday.css?v=153','board-views.css?v=12']);
 syncEssentialColumnsTheme(false,doc);
 assert.equal(links.length,0);
});

test('the column picker lists Essentials in monday.com order and creates with its defaults',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/BOARD_PICKER_ESSENTIALS=\['status','dropdown','text','date','people','number'\]/);
 assert.match(app,/if\(type==='status'\)return newStatusConfig\(\);/);
 assert.match(app,/if\(type==='dropdown'\)return \{options:\[\],limit_one:false\};/);
 assert.match(app,/if\(type==='date'\)return \{include_time:false,first_day:'monday'\};/);
 assert.match(app,/case 'board-column-add-right-type':\{/);
 // Status cells open the monday.com popover, not the generic list editor.
 assert.match(app,/if\(openEssentialCellPicker\(itemId,key,button\)\)break;/);
 assert.match(app,/if\(col\.data_type==='status'\)\{\n  openStatusPicker\(trigger/);
});

test('Numbers editing accepts only a number and Text suggests earlier values',()=>{
 const editor=readFileSync('frontend/board/inline/ui/BoardCellEditor.tsx','utf8');
 assert.match(editor,/if \(type === "number"\) return <NumberEditor/);
 assert.match(editor,/\/\^-\?\\d\*\\\.\?\\d\*\$\/\.test\(next\)/);
 assert.match(editor,/function TextEditor/);
});

test('an empty Dropdown label list is kept by the normalizer migration',()=>{
 const sql=readFileSync('supabase/migrations/20261224120000_board_dropdown_allow_empty_labels.sql','utf8');
 const dropdown=sql.slice(sql.indexOf("elsif p_type = 'dropdown'"),sql.indexOf("elsif p_type = 'number'"));
 assert.match(dropdown,/if options is null or jsonb_typeof\(options\) <> 'array' then/);
 assert.doesNotMatch(dropdown,/jsonb_array_length\(options\) = 0 then/);
 assert.match(sql,/CREATE OR REPLACE FUNCTION public\.work_board_normalize_column_shape/);
});
