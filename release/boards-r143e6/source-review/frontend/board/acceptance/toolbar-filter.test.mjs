import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultFilters,filterColumns,filterCount,timeBucket,matchesFilters,facetOptions,updateFilters,renderFilterPanel,rootFilterOrder} from '../presentation/toolbar-filter.js';
const cols=filterColumns([{key:'record',title:'Name',type:'text'},{key:'col:t',title:'Start',type:'time'}]);
const rows=[{id:'a',group_id:'g1'},{id:'b',group_id:'g2'},{id:'c',group_id:'g1'}];const groups=new Map([['g1',{id:'g1',title:'Monday'}],['g2',{id:'g2',title:'Tuesday'}]]);const index=new Map(rows.map((r,i)=>[r.id,new Map([['record',{display:i<2?'Email checks':'Log-in'}],['col:t',{display:['05:00 AM','13:00',''][i]}]])]));
const match=cfg=>rows.filter(r=>matchesFilters(r,cfg,cols,index,groups)).map(r=>r.id);const change=(cfg,action)=>updateFilters(cfg,action,cols);const quick=(cfg,key,value)=>change(cfg,{kind:'quick',key,value});
test('time buckets, midnight, noon and invalid input',()=>{assert.equal(timeBucket('12:00 AM'),'Early Morning');assert.equal(timeBucket('12:00 PM'),'Afternoon');assert.equal(timeBucket('08:15 AM'),'Morning');assert.equal(timeBucket('18:00'),'Night');assert.equal(timeBucket('25:00'),'');});
test('quick same column OR, different columns AND, clear',()=>{const initial=defaultFilters();let cfg=quick(initial,'record','v:Email checks');assert.deepEqual(match(cfg),['a','b']);cfg=quick(cfg,'__group','g:g1');assert.deepEqual(match(cfg),['a']);cfg=quick(cfg,'record','v:Log-in');assert.deepEqual(match(cfg),['a','c']);assert.equal(filterCount(cfg),3);assert.deepEqual(match(change(cfg,{kind:'clear'})),['a','b','c']);assert.equal(filterCount(initial),0);});
test('time facets and blank counts use actual matching rows',()=>{const opts=facetOptions(cols[1],rows,[rows[0]],index,groups);assert.deepEqual(opts.map(v=>[v.label,v.count]),[['Early Morning',1],['Afternoon',0],['Blank',0]]);assert.deepEqual(match(quick(defaultFilters(),'col:t','v:')),['c']);});
test('advanced incomplete conditions do not filter; valid rules and groups do',()=>{let cfg=change(defaultFilters(),{kind:'key',group:0,rule:0,value:'record'});assert.equal(filterCount(cfg),0);cfg=change(cfg,{kind:'value',group:0,rule:0,value:'v:Email checks'});assert.deepEqual(match(cfg),['a','b']);cfg=change(cfg,{kind:'new',group:0});cfg=change(cfg,{kind:'key',group:0,rule:1,value:'col:t'});cfg=change(cfg,{kind:'op',group:0,rule:1,value:'empty'});assert.deepEqual(match(cfg),[]);cfg=change(cfg,{kind:'join',group:0,value:'or'});assert.deepEqual(match(cfg),['a','b','c']);cfg=change(cfg,{kind:'group'});cfg=change(cfg,{kind:'key',group:1,rule:0,value:'__group'});cfg=change(cfg,{kind:'value',group:1,rule:0,value:'g:g1'});assert.deepEqual(match(cfg),['a','b','c']);});
test('switch preserves criteria; text match and remove',()=>{let cfg=defaultFilters();cfg=change(cfg,{kind:'key',group:0,rule:0,value:'record'});cfg=change(cfg,{kind:'op',group:0,rule:0,value:'contains'});cfg=change(cfg,{kind:'value',group:0,rule:0,value:'EMAIL'});assert.deepEqual(match(cfg),['a','b']);assert.deepEqual(match(change(cfg,{kind:'remove',group:0,rule:0})),['a','b','c']);});
test('panels show counts, tooltips, controls and no AI',()=>{const args={columns:cols,all:rows,visible:rows,index,groups,cfg:defaultFilters(),noun:'activity',plural:'activities',partial:false};const q=renderFilterPanel(args);assert.match(q,/Showing all of 3 activities/);assert.match(q,/Name is Email checks/);assert.match(q,/No changes were made/);assert.match(q,/Switch to advanced filters/);const a=renderFilterPanel({...args,mode:'advanced'});assert.match(a,/\+ New filter/);assert.match(a,/\+ New group/);assert.match(a,/Switch to quick filters/);assert.doesNotMatch(a,/Filter with AI/);assert.match(renderFilterPanel({...args,partial:true}),/3 loaded activities/);});
test('advanced dropdowns are searchable and dependency prompts are available before selecting a column',()=>{const args={columns:cols,all:rows,visible:rows,index,groups,cfg:defaultFilters(),noun:'item',plural:'items',mode:'advanced'};const html=renderFilterPanel(args);assert.equal((html.match(/popover="manual"/g)||[]).length,3);assert.equal((html.match(/Choose a column/g)||[]).length,2);assert.match(html,/There are no active filters/);assert.match(html,/No changes were made/);assert.match(html,/Item columns/);assert.match(html,/Subitem columns/);assert.doesNotMatch(html,/data-mb91-clear/);let cfg=change(args.cfg,{kind:'key',group:0,rule:0,value:'record'});const selected=renderFilterPanel({...args,cfg});assert.match(selected,/data-mb91-clear/);assert.match(selected,/data-mb91-value="is"/);assert.match(selected,/data-mb91-value="v:Email checks"/);assert.match(selected,/data-aps-board-tip="Email checks"/);assert.doesNotMatch(selected,/There are no active filters/);});
test('text condition dropdown preserves raw search value, equality uses encoded values',()=>{const args={columns:cols,all:rows,visible:rows,index,groups,noun:'item',plural:'items',mode:'advanced'};let cfg=change(defaultFilters(),{kind:'key',group:0,rule:0,value:'record'});cfg=change(cfg,{kind:'op',group:0,rule:0,value:'contains'});const html=renderFilterPanel({...args,cfg});assert.match(html,/data-kind="value"[^>]*data-free="true"/);assert.match(html,/data-mb91-value="Email checks"/);assert.doesNotMatch(html,/data-mb91-value="v:Email checks"/);});
test('advanced column glyphs keep real column labels and dependency prompts have a single text element',()=>{const html=renderFilterPanel({columns:cols,all:rows,visible:rows,index,groups,cfg:defaultFilters(),noun:'item',plural:'items',mode:'advanced'});assert.match(html,/mb91-glyph-time"[^>]*><svg[^>]*><circle/);assert.equal((html.match(/<span>Choose a column<\/span>/g)||[]).length,2);assert.match(html,/mb91-glyph-text[^>]*>Tᴛ<\/span><span>Name<\/span>/);assert.doesNotMatch(html,/data-mb91-value="Last updated"/);});

test('new advanced filter uses a custom And/Or dropdown and keeps group logic synchronized',()=>{
 const args={columns:cols,all:rows,visible:rows,index,groups,noun:'item',plural:'items',mode:'advanced'};
 let cfg=defaultFilters();assert.doesNotMatch(renderFilterPanel({...args,cfg}),/data-kind="join"/);
 cfg=change(cfg,{kind:'new',group:0});let html=renderFilterPanel({...args,cfg});
 assert.match(html,/data-kind="join" data-group="0" data-rule="1"/);
 assert.match(html,/id="mb91-0-1-join" popover="manual"/);
 assert.match(html,/aria-selected="true" data-mb91-value="and"/);
 assert.match(html,/aria-selected="false" data-mb91-value="or"/);
 assert.doesNotMatch(html,/<select[^>]*Combine filters/);
 cfg=change(cfg,{kind:'join',group:0,rule:1,value:'or'});cfg=change(cfg,{kind:'new',group:0});html=renderFilterPanel({...args,cfg});
 assert.equal((html.match(/aria-selected="true" data-mb91-value="or"/g)||[]).length,1);
 assert.match(html,/<span class="mb97-inherited-join">Or<\/span>/);
 assert.equal(new Set([...html.matchAll(/id="(mb91-[^"]+)"/g)].map(m=>m[1])).size,10);
 assert.equal(change(cfg,{kind:'join',group:0,value:'invalid'}).groups[0].join,'or');
});


test('new advanced group has an external And/Or and internal Where; root actions remain outside',()=>{
 const args={columns:cols,all:rows,visible:rows,index,groups,noun:'item',plural:'items',mode:'advanced'};
 let cfg=change(defaultFilters(),{kind:'group'});
 const html=renderFilterPanel({...args,cfg});
 assert.match(html,/class="mb90-rule-group mb90-group-box"/);
 assert.match(html,/class="mb95-group-wrap"><div class="mb95-group-connector"><div class="mb91-select" data-kind="join" data-group="1" data-rule="-1"/);
 assert.match(html,/class="mb90-rule-group mb90-group-box"><div class="mb90-rule"><div class="mb93-connector">Where<\/div>/);
 assert.doesNotMatch(html,/data-kind="join" data-group="1" data-rule="0"/);
 assert.match(renderFilterPanel({...args,cfg:change(cfg,{kind:"new",group:1})}),/data-kind="join" data-group="1" data-rule="1"/);
 assert.doesNotMatch(html,/And group 2/);
 assert.match(html,/mb90-add mb90-add-group/);
 assert.match(html,/mb90-add mb90-add-root/);
 const rootButtons=(html.match(/mb90-add-root[\s\S]*?\+ New filter[\s\S]*?\+ New group/)||[]).length;
 assert.equal(rootButtons,1);
});

 test('external group operator and internal rule operator are independent; incomplete groups are ignored',()=>{
 let cfg=defaultFilters();const rule=(key,op,value)=>({key,op,value});cfg.groups[0].rules=[rule('record','is','v:Email checks')];cfg=change(cfg,{kind:'group'});cfg.groups[1].rules=[rule('col:t','empty',''),rule('__group','is','g:g1')];
 assert.deepEqual(match(cfg),[]);cfg=change(cfg,{kind:'join',group:1,rule:-1,value:'or'});assert.equal(cfg.groups[1].join,'and');assert.deepEqual(match(cfg),['a','b','c']);
 cfg=change(cfg,{kind:'join',group:1,rule:-1,value:'and'});cfg=change(cfg,{kind:'join',group:1,rule:1,value:'or'});assert.equal(cfg.groups[1].outerJoin,'and');assert.deepEqual(match(cfg),['a']);
 cfg=change(cfg,{kind:'group'});assert.deepEqual(match(cfg),['a']);
 cfg=change(cfg,{kind:'remove',group:1,rule:1});assert.deepEqual(match(cfg),[]);cfg=change(cfg,{kind:'remove',group:1,rule:0});assert.deepEqual(match(cfg),['a','b']);
 });
 test('removing the last root rule preserves the nested group and its Where row',()=>{let cfg=change(defaultFilters(),{kind:'group'});cfg.groups[1].rules=[{key:'record',op:'is',value:'v:Log-in'}];cfg=change(cfg,{kind:'remove',group:0,rule:0});assert.equal(cfg.groups.length,2);assert.equal(cfg.groups[0].rules[0].key,'');assert.deepEqual(match(cfg),['c']);});

 test('root sequence and nested rule sets inherit only their own first logical selector; deleting promotes the next row',()=>{
 const args={columns:cols,all:rows,visible:rows,index,groups,noun:'item',plural:'items',mode:'advanced'};
 let cfg=defaultFilters();for(let i=0;i<3;i++)cfg=change(cfg,{kind:'new',group:0});cfg=change(cfg,{kind:'group'});for(let i=0;i<3;i++)cfg=change(cfg,{kind:'new',group:1});
 cfg=change(cfg,{kind:'join',group:0,rule:1,value:'or'});let html=renderFilterPanel({...args,cfg});
 assert.equal((html.match(/class="mb97-inherited-join">Or</g)||[]).length,3);assert.equal((html.match(/class="mb97-inherited-join">And</g)||[]).length,2);
 assert.equal((html.match(/data-kind="join"/g)||[]).length,2);assert.doesNotMatch(html,/data-kind="join" data-group="[01]" data-rule="[23]"/);
 cfg=change(cfg,{kind:'join',group:1,rule:1,value:'or'});cfg=change(cfg,{kind:'new',group:1});html=renderFilterPanel({...args,cfg});assert.equal((html.match(/class="mb97-inherited-join">Or</g)||[]).length,6);assert.equal(cfg.groups[1].outerJoin,'or');
 cfg=change(cfg,{kind:'remove',group:0,rule:1});html=renderFilterPanel({...args,cfg});assert.match(html,/data-kind="join" data-group="0" data-rule="1"/);assert.equal(cfg.groups[0].join,'or');
 });

const advancedHtml=cfg=>renderFilterPanel({columns:cols,all:rows,visible:rows,index,groups,cfg,noun:'item',plural:'items',mode:'advanced'});
test('group-first insertion keeps group ahead of subsequent root rows and shares operator',()=>{
 let cfg=change(defaultFilters(),{kind:'group'});cfg=change(cfg,{kind:'new',group:0});cfg=change(cfg,{kind:'new',group:0});cfg=change(cfg,{kind:'group'});
 assert.deepEqual(rootFilterOrder(cfg),[{group:0,rule:0},{group:1,rule:-1},{group:0,rule:1},{group:0,rule:2},{group:2,rule:-1}]);
 cfg=change(cfg,{kind:'join',group:1,rule:-1,value:'or'});let html=advancedHtml(cfg);assert.equal((html.match(/data-kind="join"/g)||[]).length,1);assert.match(html,/data-kind="join" data-group="1" data-rule="-1"/);assert.equal((html.match(/mb97-inherited-join">Or</g)||[]).length,3);assert.ok(html.indexOf('data-kind="join" data-group="1"')<html.indexOf('data-kind="key" data-group="0" data-rule="1"'));
 cfg=change(cfg,{kind:'join',group:1,rule:-1,value:'and'});assert.equal((advancedHtml(cfg).match(/mb97-inherited-join">And</g)||[]).length,3);
 cfg=change(cfg,{kind:'remove',group:1,rule:0});assert.deepEqual(rootFilterOrder(cfg),[{group:0,rule:0},{group:0,rule:1},{group:0,rule:2},{group:1,rule:-1}]);assert.match(advancedHtml(cfg),/data-kind="join" data-group="0" data-rule="1"/);
});
test('filter-first sequence appends groups and rules in click order, promotes next connector on removal',()=>{
 let cfg=change(defaultFilters(),{kind:'new',group:0});cfg=change(cfg,{kind:'group'});cfg=change(cfg,{kind:'new',group:0});cfg=change(cfg,{kind:'join',group:0,rule:1,value:'or'});
 assert.deepEqual(rootFilterOrder(cfg),[{group:0,rule:0},{group:0,rule:1},{group:1,rule:-1},{group:0,rule:2}]);assert.equal((advancedHtml(cfg).match(/mb97-inherited-join">Or</g)||[]).length,2);
 cfg=change(cfg,{kind:'remove',group:0,rule:1});assert.match(advancedHtml(cfg),/data-kind="join" data-group="1" data-rule="-1"/);assert.equal(cfg.groups[0].join,'or');
});
test('root AND/OR combines nested group as a single operand and leaves quick filters independent',()=>{
 let cfg=defaultFilters();cfg.groups[0].rules[0]={key:'record',op:'is',value:'v:Email checks'};cfg=change(cfg,{kind:'group'});cfg.groups[1].rules=[{key:'col:t',op:'empty',value:''},{key:'__group',op:'is',value:'g:g1'}];cfg=change(cfg,{kind:'new',group:0});cfg.groups[0].rules[1]={key:'__group',op:'is',value:'g:g2'};
 assert.deepEqual(match(cfg),[]);cfg=change(cfg,{kind:'join',group:1,rule:-1,value:'or'});assert.deepEqual(match(cfg),['a','b','c']);assert.equal(cfg.groups[1].join,'and');cfg=quick(cfg,'__group','g:g1');assert.deepEqual(match(cfg),['a','c']);assert.equal(filterCount(cfg),5);
 cfg=change(cfg,{kind:'clear'});assert.deepEqual(rootFilterOrder(cfg),[{group:0,rule:0}]);assert.equal(cfg.groups[0].join,'and');
});
