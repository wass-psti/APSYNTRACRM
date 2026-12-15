import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 supportsForegroundPopover,showForegroundPopover,isForegroundPositionValid,calculateMenuPlacement,
 calculateActionMenuPlacement,calculateSelectMenuPlacement
} from '../foreground-overlay.js';

const implementation=readFileSync('frontend/foreground-overlay.js','utf8');
const manager=readFileSync('frontend/dropdown-manager.js','utf8');
const css=readFileSync('frontend/foreground-overlay.css','utf8');
const select=readFileSync('frontend/select-experience.js','utf8');
const action=readFileSync('frontend/action-menu-experience.js','utf8');
const search=readFileSync('frontend/search-experience.js','utf8');
const html=readFileSync('index.html','utf8');
const smoke=readFileSync('scripts/pages-smoke.mjs','utf8');

function classSet(){
 const data=new Set();
 return {add:(...names)=>names.forEach(name=>data.add(name)),
  remove:(...names)=>names.forEach(name=>data.delete(name)),
  contains:name=>data.has(name)};
}
function fixture({supported=true,anchorSupport=true,positionAreaSupport=true,
 tryFallbackSupport=true,cssom=true,
 href='https://wass-psti.github.io/APSYNTRACRM/frontend/foreground-overlay.css'}={}){
 const rules=[],pending=[];
 const sheet={
  href,
  cssRules:rules,
  insertRule(text,index){
   const values=new Map();
   const rule={cssText:text,style:{
    setProperty:(name,value)=>values.set(name,value),
    getPropertyValue:name=>values.get(name)||''
   }};
   rules.splice(index,0,rule);return index;
  },
  deleteRule(index){rules.splice(index,1);}
 };
 const listeners=new Map();
 const window={
  CSS:{supports:(key,value)=>{
   if(!supported||!anchorSupport)return false;
   return key==='position-anchor'&&value==='auto'||
    key==='position-area'&&positionAreaSupport&&value==='bottom span-left'||
    key==='position-try-fallbacks'&&tryFallbackSupport&&value==='flip-block,flip-inline';
  }},
  innerWidth:1100,innerHeight:820,
  location:{origin:'https://wass-psti.github.io'},
  requestAnimationFrame:callback=>{pending.push(callback);return pending.length;},
  cancelAnimationFrame:()=>{},
  addEventListener:(name,fn)=>listeners.set('window:'+name,fn),
  removeEventListener:name=>listeners.delete('window:'+name),
 };
 const document={
  defaultView:window,
  baseURI:'https://wass-psti.github.io/APSYNTRACRM/',
  styleSheets:cssom?[sheet]:[],
  createElement:()=>supported?{showPopover(){}}:{},
  addEventListener:(name,fn)=>listeners.set('document:'+name,fn),
  removeEventListener:name=>listeners.delete('document:'+name)
 };
 const trigger={isConnected:true,classList:classSet(),
  getBoundingClientRect:()=>({left:700,right:738,top:310,bottom:348})};
 const attributes=new Map();
 let open=false,shown=0,hidden=0;
 const menu={
  id:'aps-action-menu-fixture',ownerDocument:document,isConnected:true,
  classList:classSet(),closest:selector=>selector==='#app'?{}:null,
  getBoundingClientRect(){
   const match=rules.find(rule=>rule.cssText.startsWith('#app #'+this.id));
   const left=Number.parseFloat(match?.style.getPropertyValue('left'));
   const top=Number.parseFloat(match?.style.getPropertyValue('top'));
   const x=Number.isFinite(left)?left:0,y=Number.isFinite(top)?top:0;
   return {left:x,top:y,right:x+210,bottom:y+120,width:210,height:120};
  },
  getAttribute:name=>attributes.has(name)?attributes.get(name):null,
  setAttribute:(name,value)=>attributes.set(name,String(value)),
  removeAttribute:name=>attributes.delete(name),
  showPopover(options){
   if(options?.source)assert.equal(options.source,trigger);
   open=true;shown++;
  },
  hidePopover(){open=false;hidden++;},
  matches:selector=>selector===':popover-open'&&open
 };
 return {document,window,sheet,rules,listeners,trigger,menu,
  flush(){
   const jobs=pending.splice(0);jobs.forEach(fn=>fn(0));
  },
  get open(){return open;},get shown(){return shown;},
  get hidden(){return hidden;}
 };
}
test('feature detection requires the native Popover API but not CSS anchor positioning',()=>{
 const yes=fixture();
 assert.equal(supportsForegroundPopover(yes.document),true);
 const no=fixture({supported:false});
 assert.equal(supportsForegroundPopover(no.document),false);
 assert.equal(supportsForegroundPopover(null),false);
 const docs={defaultView:yes.document.defaultView,createElement:()=>({})};
 assert.equal(supportsForegroundPopover(docs),false);
 assert.equal(showForegroundPopover(no.menu,no.trigger),null);
 assert.equal(no.open,false);
});
test('foreground overlay is top-layer, keeps native DOM ancestry and cleans up all mutations',()=>{
 const f=fixture();
 const parent={name:'original form and delegated event ancestor'};
 f.menu.parentElement=parent;
 const stop=showForegroundPopover(f.menu,f.trigger,{kind:'select'});
 assert.equal(typeof stop,'function');
 assert.equal(f.shown,1);
 assert.equal(f.open,true);
 assert.equal(f.menu.parentElement,parent,'popover must not move the DOM');
 assert.equal(f.menu.getAttribute('popover'),'manual');
 assert.equal(f.menu.classList.contains('aps-foreground-menu'),true);
 assert.equal(f.trigger.classList.contains('aps-foreground-anchor-select'),true);
 assert.equal(f.menu.classList.contains('aps-foreground-select'),true);
 stop();
 assert.equal(f.open,false);
 assert.equal(f.hidden,1);
 assert.equal(f.menu.getAttribute('popover'),null);
 assert.equal(f.trigger.classList.contains('aps-foreground-anchor-select'),false);
 assert.equal(f.menu.classList.contains('aps-foreground-surface'),false);
 assert.equal(f.menu.classList.contains('aps-foreground-menu'),false);
 assert.doesNotThrow(stop);
});
test('only measured popovers explicitly disable native anchor geometry',()=>{
 const measured=fixture();
 const release=showForegroundPopover(measured.menu,measured.trigger,{kind:'menu',allowAnchorFallback:true});
 assert.match(measured.rules[0].cssText,/position-anchor:none!important/);
 assert.match(measured.rules[0].cssText,/position-area:none!important/);
 assert.match(measured.rules[0].cssText,/position-try-fallbacks:none!important/);
 release();
 assert.equal(measured.rules.length,0);

 const anchorFallback=fixture({cssom:false});
 const releaseFallback=showForegroundPopover(anchorFallback.menu,anchorFallback.trigger,{
  kind:'menu',allowAnchorFallback:true
 });
 assert.equal(anchorFallback.open,true);
 assert.equal(anchorFallback.rules.length,0);
 releaseFallback();
});

test('opening another surface preserves both independent popovers and their state',()=>{
 const first=fixture(),second=fixture();
 // Both surfaces share one document and stylesheet.
 second.menu.ownerDocument=first.document;
 second.menu.id='aps-action-menu-second';
 const closed=[];
 const endFirst=showForegroundPopover(first.menu,first.trigger,{
  kind:'select',onDismiss:()=>closed.push('first closed')
 });
 assert.equal(first.open,true);
 const endSecond=showForegroundPopover(second.menu,second.trigger,{
  kind:'action',onDismiss:()=>closed.push('second closed')
 });
 assert.deepEqual(closed,[]);
 assert.equal(first.open,true);
 assert.equal(second.open,true);
 endSecond();
 assert.deepEqual(closed,[]);
 assert.equal(second.open,false);
 assert.equal(first.open,true);
 endFirst();
 assert.equal(first.open,false);
});

test('search falls back instead of flashing at an unresolved origin when CSSOM and anchor support are absent',()=>{
 const f=fixture({supported:true,anchorSupport:false,cssom:false});
 assert.equal(supportsForegroundPopover(f.document),true);
 assert.equal(showForegroundPopover(f.menu,f.trigger,{kind:'search'}),null);
 assert.equal(f.open,false);
 assert.equal(f.shown,0);
});
test('shared placement flips, shifts and constrains generic menus near viewport edges',()=>{
 const viewport={left:0,top:0,width:390,height:667};
 const anchor={left:350,right:378,top:610,bottom:646};
 const menu={width:260,height:560};
 const position=calculateMenuPlacement(anchor,menu,viewport,{
  gap:8,padding:10,maxHeight:560,align:'end'
 });
 assert.ok(position);
 assert.equal(position.placement,'top-end');
 assert.ok(position.left>=10);
 assert.ok(position.left+position.width<=380);
 assert.ok(position.top>=10);
 assert.ok(position.top+Math.min(menu.height,position.maxHeight)<=657);
 const topMenu=calculateMenuPlacement(
  {left:12,right:48,top:12,bottom:48},
  {width:240,height:180},viewport,{align:'start'}
 );
 assert.equal(topMenu.placement,'bottom-start');
 assert.ok(topMenu.left>=10);
 assert.ok(topMenu.top>=10);
});

test('modal and command menu existing popover state is restored on cleanup',()=>{
 const f=fixture();
 f.menu.setAttribute('popover','auto');
 const done=showForegroundPopover(f.menu,f.trigger,{kind:'search'});
 done();
 assert.equal(f.menu.getAttribute('popover'),'auto');
 assert.equal(f.menu.classList.contains('aps-foreground-surface'),false);
});
test('dialogs mounted next to the CRM shell receive an isolated measured rule',()=>{
 const f=fixture();
 const dialog={};
 f.menu.closest=selector=>selector.includes('[role="dialog"]')?dialog:null;
 const stop=showForegroundPopover(f.menu,f.trigger,{kind:'select'});
 assert.equal(typeof stop,'function');
 assert.match(f.rules[0].cssText,/^:root #aps-action-menu-fixture#aps-action-menu-fixture:popover-open/);
 stop();
 assert.equal(f.rules.length,0);
 const unmanaged=fixture();
 unmanaged.menu.closest=()=>null;
 assert.equal(showForegroundPopover(unmanaged.menu,unmanaged.trigger,{kind:'select'}),null);
});
test('only approved surface categories can use the shared top layer',()=>{
 const f=fixture();
 assert.equal(showForegroundPopover(f.menu,f.trigger,{kind:'tooltip'}),null);
 assert.equal(f.shown,0);
 assert.equal(showForegroundPopover({...f.menu,isConnected:false},f.trigger),null);
 assert.equal(showForegroundPopover(f.menu,{...f.trigger,isConnected:false}),null);
 assert.match(manager,/new WeakMap\(\)/);
 assert.match(implementation,/new Set\(\[\s*'select'\s*,\s*'action'\s*,\s*'search'\s*,\s*'menu'\s*\]\)/);
});
test('select options retain their original native form and work outside clipped board cells',()=>{
 assert.match(select,/import \{showForegroundPopover,supportsForegroundPopover\} from '\.\/foreground-overlay\.js(?:\?v=[^']+)?'/);
 assert.match(select,/stopForeground=showForegroundPopover\(panel,trigger,\{/);
 assert.match(select,/kind:'select',maxHeight:360,onDismiss:reason=>close\(reason==='escape'\)/);
 assert.match(select,/if\(!stopForeground\)\{\s*stopManager=registerOpenDropdown\(trigger,panel,reason=>close\(reason==='escape'\)\);\s*if\(!stopManager\)\{close\(false\);return;\}/);
 assert.match(select,/stopForeground\?\.\(\);stopForeground=null/);
 assert.match(select,/if\(win\.CSS\?\.supports&&!supportsForegroundPopover\(doc\)\)return/);
 assert.match(select,/select\.dispatchEvent\(new Event\('change',\{bubbles:true\}\)\)/);
 assert.match(select,/anchor\.append\(select,trigger\)/);
 assert.match(select,/anchor\.append\(panel\)/);
 assert.match(css,/\.aps-select-listbox\.aps-foreground-select:popover-open/);
 assert.match(css,/position-anchor:auto!important/);
});
test('board, group and column action menus stay in the delegated click hierarchy',()=>{
 assert.match(action,/showForegroundPopover\(menu,trigger,\{/);
 assert.match(action,/kind:'action',onDismiss:reason=>close\(reason==='escape'\)/);
 assert.match(action,/stopForeground\?\.\(\);stopForeground=null/);
 assert.match(action,/const stopForeground=showForegroundPopover\(menu,trigger/);
 assert.match(action,/if\(!stopForeground\)\{\s*queueMicrotask/);
 assert.match(action,/trigger\.setAttribute\('aria-haspopup','menu'\)/);
 assert.match(action,/keyboard\.focusBoundary\(\)/);
 assert.doesNotMatch(implementation,/appendChild|append\(menu\)|document\.body\.append/);
 assert.match(css,/\.aps-action-popover\.aps-foreground-action:popover-open/);
 assert.match(css,/position-anchor:auto!important/);
});
test('search suggestions retain input focus and original filtering with top-layer positioning',()=>{
 assert.match(search,/stopForeground=showForegroundPopover\(menu,input,\{/);
 assert.match(search,/kind:'search',maxHeight:315,onDismiss:\(\)=>close\(\)/);
 assert.match(search,/if\(!stopForeground\)\{\s*stopManager=registerOpenDropdown\(input,menu,\(\)=>close\(\)\);\s*if\(!stopManager\)\{close\(\);return;\}/);
 assert.match(search,/stopForeground\?\.\(\);stopForeground=null/);
 assert.match(search,/input\.dispatchEvent\(new Event\('input',\{bubbles:true\}\)\)/);
 assert.match(implementation,/calculateMenuPlacement\(anchor,\s*before,\s*viewport/);
 assert.match(implementation,/const placementRule = createPlacementRule\(doc, menu, maxHeight\)/);
 assert.match(css,/\.aps-foreground-menu:popover-open/);
});
test('overlay CSS uses the browser top layer and measured CSP-compatible placement',()=>{
 for(const token of [
  '.aps-foreground-menu:popover-open',
  'aps-foreground-pending',
  ':popover-open','@media(prefers-reduced-motion:reduce)'
 ])assert.ok(css.includes(token),token);
 assert.doesNotMatch(css,/z-index:\s*\d+|@import|url\(https?:|will-change|animation:.*infinite/);
 assert.match(implementation,/rule\.style\.setProperty\('top'/);
 assert.match(implementation,/calculateMenuPlacement\(anchor,\s*before,\s*viewport/);
 assert.match(implementation,/position-anchor:none!important/);
 assert.doesNotMatch(implementation,/menu\.style\.|trigger\.style\.|setAttribute\s*\(\s*['"]style['"]/);
 assert.match(html,/style-src-attr 'none'/);
 assert.match(html,/script-src 'self' https:\/\/unpkg\.com;/);
});
test('production Pages manifest protects shared overlay code and overlay CSS',()=>{
 assert.match(html,/frontend\/foreground-overlay\.css/);
 assert.ok(html.indexOf('frontend/foreground-overlay.css')>
  html.indexOf('frontend/platform-sync.css'));
 assert.match(smoke,/'frontend\/foreground-overlay\.js'/);
 assert.match(smoke,/'frontend\/foreground-overlay\.css'/);
 assert.doesNotMatch(implementation,/fetch\(|\.rpc\(|setTimeout\(|setInterval\(|localStorage|sessionStorage|sendBeacon/);
});

test('measured placement avoids implicit anchor dependence and unnamed top-left popovers',()=>{
 assert.match(implementation,/menu\.showPopover\(\{source: trigger\}\)/);
 assert.match(implementation,/calculateMenuPlacement\(anchor, before, viewport/);
 assert.match(implementation,/getBoundingClientRect\(\)/);
 assert.match(implementation,/position-anchor:none!important/);
 assert.match(implementation,/if \(!placementRule && !anchorFallback\) \{/);
 assert.match(implementation,/const anchorFallback = !placementRule && kind === 'menu' &&\s*allowAnchorFallback && supportsCssAnchorPositioning\(doc\)/);
 assert.match(implementation,/css\?\.supports\?\.\('position-area', 'bottom span-left'\)/);
 assert.match(implementation,/css\?\.supports\?\.\('position-try-fallbacks', 'flip-block,flip-inline'\)/);
 assert.match(implementation,/isMenuAdjacentToAnchor\(anchor, after\)/);
 assert.match(implementation,/isForegroundPositionValid\(anchor, after, viewport\)/);
 assert.match(css,/\.aps-action-popover\.aps-foreground-action:popover-open/);
 assert.match(css,/\.aps-select-listbox\.aps-foreground-select:popover-open/);
 assert.match(css,/\.aps-search-suggestions\.aps-foreground-search:popover-open/);
 assert.match(css,/\.aps-foreground-menu:popover-open/);
 assert.doesNotMatch(css,/position-anchor:--aps-foreground-/);
});
test('viewport-relative geometry accepts adjacent dropdowns at all edges and rejects 0,0 regressions',()=>{
 const trigger={left:1020,right:1060,top:590,bottom:628};
 const flipped={left:845,right:1060,top:370,bottom:582,width:215,height:212};
 const below={left:845,right:1060,top:636,bottom:780,width:215,height:144};
 const misplaced={left:0,right:215,top:0,bottom:144,width:215,height:144};
 const viewport={width:1100,height:820};
 assert.equal(isForegroundPositionValid(trigger,flipped,viewport),true);
 assert.equal(isForegroundPositionValid(trigger,below,viewport),true);
 assert.equal(isForegroundPositionValid(trigger,misplaced,viewport),false);
 assert.equal(isForegroundPositionValid(
  {left:12,right:50,top:12,bottom:48},
  {left:12,right:222,top:56,bottom:220,width:210,height:164},viewport),true);
 assert.equal(isForegroundPositionValid(trigger,{...below,left:NaN},viewport),false);
 assert.equal(isForegroundPositionValid(trigger,{...below,width:0},viewport),false);
});
function measuredFixture(){
 const f=fixture();
 let trigger={left:960,right:1000,top:360,bottom:398};
 const defaultRect=f.menu.getBoundingClientRect.bind(f.menu);
 f.trigger.getBoundingClientRect=()=>trigger;
 f.menu.getBoundingClientRect=()=>defaultRect();
 return {f,events:f.listeners,flush:()=>f.flush(),
  moveTrigger(rect){trigger=rect;},
  moveMenu(rect){f.menu.getBoundingClientRect=()=>rect;}
 };
}
test('unresolved top-left placement is never displayed: hidden until checked then restored to local fallback',()=>{
 const m=measuredFixture(),failures=[];
 const stop=showForegroundPopover(m.f.menu,m.f.trigger,{
  kind:'action',onPlacementFailure:()=>failures.push('failed anchor')
 });
 assert.equal(m.f.menu.classList.contains('aps-foreground-pending'),true);
 assert.equal(m.f.open,true);
 m.moveMenu({left:0,right:210,top:0,bottom:144,width:210,height:144});
 m.flush();
 assert.deepEqual(failures,['failed anchor']);
 assert.equal(m.f.open,false);
 assert.equal(m.f.menu.classList.contains('aps-foreground-pending'),false);
 assert.equal(m.f.menu.getAttribute('popover'),null);
 assert.doesNotThrow(stop);
});
test('valid placement reveals menu, tracks scroll/resize and disposes listeners when closed',()=>{
 const m=measuredFixture();
 const stop=showForegroundPopover(m.f.menu,m.f.trigger,{kind:'action'});
 m.flush();
 assert.equal(m.f.open,true);
 assert.equal(m.f.menu.classList.contains('aps-foreground-pending'),false);
 assert.equal(typeof m.events.get('document:scroll'),'function');
 assert.equal(typeof m.events.get('window:resize'),'function');
 m.moveTrigger({left:500,right:540,top:100,bottom:138});
 m.moveMenu({left:330,right:540,top:146,bottom:290,width:210,height:144});
 m.events.get('document:scroll')();
 m.flush();
 assert.equal(m.f.open,true);
 stop();
 assert.equal(m.events.size,0);
 assert.equal(m.f.open,false);
});
test('engines rejecting the optional showPopover source use measured CSSOM placement',()=>{
 const f=fixture();
 let calls=0;
 const original=f.menu.showPopover.bind(f.menu);
 f.menu.showPopover=options=>{
  calls++;
  if(options?.source)throw Error('source option unsupported');
  return original(options);
 };
 const stop=showForegroundPopover(f.menu,f.trigger,{kind:'action'});
 assert.equal(typeof stop,'function');
 assert.equal(calls,2);
 f.flush();
 assert.equal(f.open,true);
 assert.equal(f.menu.classList.contains('aps-foreground-pending'),false);
 assert.equal(f.rules.length,1);
 stop();
 assert.equal(f.open,false);
 assert.equal(f.rules.length,0);
});

test('a menu is not exposed when both popover overloads fail',()=>{
 const f=fixture();
 let calls=0;
 f.menu.showPopover=()=>{calls++;throw Error('popover unavailable');};
 assert.equal(showForegroundPopover(f.menu,f.trigger,{kind:'action'}),null);
 assert.equal(calls,2);
 assert.equal(f.open,false);
 assert.equal(f.menu.getAttribute('popover'),null);
 assert.equal(f.rules.length,0);
});

test('measured action menus use actual trigger geometry rather than CSS anchors',()=>{
 const corners=[
  [{left:10,right:48,top:12,bottom:50},{width:220,height:120}],
  [{left:1040,right:1078,top:12,bottom:50},{width:220,height:120}],
  [{left:10,right:48,top:760,bottom:798},{width:220,height:120}],
  [{left:1040,right:1078,top:760,bottom:798},{width:220,height:120}]
 ];
 for(const [anchor,menu] of corners){
  const pos=calculateActionMenuPlacement(anchor,menu,{width:1100,height:820});
  assert.ok(pos,'must position a menu near each corner');
  const drawn={left:pos.left,top:pos.top,right:pos.left+220,
   bottom:pos.top+Math.min(pos.maxHeight,120),
   width:220,height:Math.min(pos.maxHeight,120)};
  assert.equal(isForegroundPositionValid(anchor,drawn,{width:1100,height:820}),true);
  assert.ok(drawn.left>=0&&drawn.right<=1100);
  assert.ok(drawn.top>=0&&drawn.bottom<=820);
 }
 assert.equal(calculateActionMenuPlacement({left:1,right:2,top:1,bottom:2},
  {width:120,height:120},{width:0,height:0}),null);
});
test('CSSOM action rule opens with measured fixed viewport coordinates and is removed on close',()=>{
 const f=fixture();
 const done=showForegroundPopover(f.menu,f.trigger,{kind:'action'});
 assert.equal(typeof done,'function');
 assert.equal(f.rules.length,1);
 assert.match(f.rules[0].cssText,/#app #aps-action-menu-fixture:popover-open/);
 assert.match(f.rules[0].cssText,/left:-10000px!important/);
 f.flush();
 assert.equal(f.menu.classList.contains('aps-foreground-pending'),false);
 const x=Number.parseFloat(f.rules[0].style.getPropertyValue('left'));
 const y=Number.parseFloat(f.rules[0].style.getPropertyValue('top'));
 assert.equal(x,528);assert.equal(y,356);
 f.trigger.getBoundingClientRect=()=>({left:360,right:398,top:260,bottom:298});
 f.listeners.get('document:scroll')();
 f.flush();
 assert.equal(Number.parseFloat(f.rules[0].style.getPropertyValue('left')),188);
 assert.equal(Number.parseFloat(f.rules[0].style.getPropertyValue('top')),306);
 done();
 assert.equal(f.rules.length,0,'no CSSOM rule leaks after dismissal');
 assert.equal(f.listeners.size,0,'no hanging scroll/resize listeners');
});
test('three-dot foreground fails safely to local native details when CSSOM is blocked',()=>{
 const f=fixture({cssom:false});
 const result=showForegroundPopover(f.menu,f.trigger,{kind:'action'});
 assert.equal(result,null);
 assert.equal(f.open,false);
 assert.equal(f.rules.length,0);
 assert.equal(f.menu.getAttribute('popover'),null);
});
test('top-left geometry failure triggers cleanup without exposing detached menu',()=>{
 const m=measuredFixture(),failures=[];
 const done=showForegroundPopover(m.f.menu,m.f.trigger,{
  kind:'action',onPlacementFailure:()=>failures.push('invalid position')
 });
 m.moveMenu({left:0,right:210,top:0,bottom:120,width:210,height:120});
 m.flush();
 assert.deepEqual(failures,['invalid position']);
 assert.equal(m.f.open,false);
 assert.equal(m.f.rules.length,0);
 assert.doesNotThrow(done);
});

test('Priority 5 bundled CSS restores top-layer action menus without weakening same-origin checks',()=>{
 const bundle=fixture({href:'https://wass-psti.github.io/APSYNTRACRM/frontend/apsyntra-styles.bundle.css?v=1'});
 const stop=showForegroundPopover(bundle.menu,bundle.trigger,{kind:'action'});
 assert.equal(typeof stop,'function');
 bundle.flush();
 assert.equal(bundle.open,true);
 assert.equal(bundle.menu.classList.contains('aps-foreground-pending'),false);
 assert.equal(bundle.rules.length,1);
 assert.match(bundle.rules[0].cssText,/position:fixed!important/);
 stop();assert.equal(bundle.rules.length,0);
 for(const href of [
  'https://evil.example/APSYNTRACRM/frontend/apsyntra-styles.bundle.css',
  'https://wass-psti.github.io/another/frontend/apsyntra-styles.bundle.css',
  'https://wass-psti.github.io/APSYNTRACRM/frontend/user-data.css'
 ]){
  const excluded=fixture({href});
  assert.equal(showForegroundPopover(excluded.menu,excluded.trigger,{kind:'action'}),null);
  assert.equal(excluded.rules.length,0);
 }
});

test('select placement chooses fit, flips vertically, clamps both horizontal edges and limits height',()=>{
 const viewport={width:1100,height:820};
 const corners=[
  {left:10,right:310,top:10,bottom:52},
  {left:790,right:1090,top:10,bottom:52},
  {left:10,right:310,top:758,bottom:800},
  {left:790,right:1090,top:758,bottom:800}
 ];
 for(const anchor of corners){
  const placement=calculateSelectMenuPlacement(anchor,{width:300,height:360},viewport);
  assert.ok(placement);
  const drawn={left:placement.left,top:placement.top,
   right:placement.left+placement.width,
   bottom:placement.top+Math.min(placement.maxHeight,360),
   width:placement.width,height:Math.min(placement.maxHeight,360)};
  assert.ok(drawn.left>=9&&drawn.right<=1091);
  assert.ok(drawn.top>=9&&drawn.bottom<=811);
  assert.equal(isForegroundPositionValid(anchor,drawn,viewport),true);
  assert.equal(placement.placement.startsWith(anchor.top>400?'top':'bottom'),true);
 }
 const tight=calculateSelectMenuPlacement(
  {left:470,right:720,top:450,bottom:490},
  {width:250,height:360},viewport);
 assert.equal(tight.placement,'top-start','top is the larger available region');
 assert.equal(calculateSelectMenuPlacement(
  {left:100,right:300,top:100,bottom:140},
  {width:220,height:220},{width:0,height:820}),null);
 const zoom=calculateSelectMenuPlacement(
  {left:165,right:315,top:480,bottom:520},{width:150,height:260},
  {left:100,top:200,width:240,height:420});
 assert.ok(zoom.left>=109&&zoom.left+zoom.width<=331);
 assert.ok(zoom.top>=209&&zoom.top+Math.min(zoom.maxHeight,260)<=611);
});

test('duplicate foreground registration cannot take ownership of an open menu',()=>{
 const f=fixture();
 const first=showForegroundPopover(f.menu,f.trigger,{kind:'action'});
 assert.equal(typeof first,'function');
 f.flush();
 const duplicate=showForegroundPopover(f.menu,f.trigger,{kind:'action'});
 assert.equal(duplicate,null);
 assert.equal(f.open,true);
 first();
 assert.equal(f.open,false);
 assert.equal(f.rules.length,0);
});

test('search returns to its Floating UI owner when measured CSSOM positioning is unavailable',()=>{
 const f=fixture({cssom:false,anchorSupport:true});
 assert.equal(showForegroundPopover(f.menu,f.trigger,{kind:'search'}),null);
 assert.equal(f.open,false);
 assert.equal(f.rules.length,0);
});

test('only the opted-in legacy menu uses a hidden-until-validated anchor fallback',()=>{
 const f=fixture({cssom:false,anchorSupport:true});
 f.menu.getBoundingClientRect=()=>({
  left:700,top:352,right:910,bottom:472,width:210,height:120
 });
 const stop=showForegroundPopover(f.menu,f.trigger,{
  kind:'menu',allowAnchorFallback:true
 });
 assert.equal(typeof stop,'function');
 assert.equal(f.menu.classList.contains('aps-foreground-pending'),true);
 f.flush();
 assert.equal(f.open,true);
 assert.equal(f.menu.classList.contains('aps-foreground-pending'),false);
 stop();
 assert.equal(f.open,false);
});

test('legacy anchor fallback accepts a correctly flipped menu above its trigger',()=>{
 const f=fixture({cssom:false,anchorSupport:true});
 f.menu.getBoundingClientRect=()=>({
  left:700,top:180,right:910,bottom:300,width:210,height:120
 });
 const stop=showForegroundPopover(f.menu,f.trigger,{
  kind:'menu',allowAnchorFallback:true
 });
 assert.equal(typeof stop,'function');
 f.flush();
 assert.equal(f.open,true);
 assert.equal(f.menu.classList.contains('aps-foreground-pending'),false);
 stop();
 assert.equal(f.open,false);
});

test('legacy anchor fallback rejects an unpositioned top-left menu before revealing it',()=>{
 const f=fixture({cssom:false,anchorSupport:true});
 f.trigger.getBoundingClientRect=()=>({
  left:0,top:0,right:38,bottom:30,width:38,height:30
 });
 const stop=showForegroundPopover(f.menu,f.trigger,{
  kind:'menu',allowAnchorFallback:true
 });
 assert.equal(typeof stop,'function');
 f.flush();
 assert.equal(f.open,false,'an overlapping menu at the viewport origin is not valid placement');
 assert.equal(f.menu.classList.contains('aps-foreground-pending'),false);
 assert.equal(f.rules.length,0);
});

test('anchor fallback cannot be enabled for selects, search or action menus',()=>{
 const f=fixture({cssom:false,anchorSupport:true});
 assert.equal(showForegroundPopover(f.menu,f.trigger,{
  kind:'action',allowAnchorFallback:true
 }),null);
 assert.equal(f.open,false);
});

test('legacy anchor fallback requires the exact CSS positioning and flip features used by TradeLink',()=>{
 const missingArea=fixture({cssom:false,positionAreaSupport:false});
 assert.equal(showForegroundPopover(missingArea.menu,missingArea.trigger,{
  kind:'menu',allowAnchorFallback:true
 }),null);
 const missingFlip=fixture({cssom:false,tryFallbackSupport:false});
 assert.equal(showForegroundPopover(missingFlip.menu,missingFlip.trigger,{
  kind:'menu',allowAnchorFallback:true
 }),null);
});

test('select overlay uses viewport CSSOM coordinates and recalculates after scrolling',()=>{
 const f=fixture();
 const stop=showForegroundPopover(f.menu,f.trigger,{kind:'select'});
 assert.equal(typeof stop,'function');
 assert.equal(f.rules.length,1);
 f.flush();
 assert.equal(f.menu.classList.contains('aps-foreground-pending'),false);
 assert.equal(f.rules[0].style.getPropertyValue('left'),'700px');
 assert.equal(f.rules[0].style.getPropertyValue('top'),'355px');
 assert.equal(f.rules[0].style.getPropertyValue('width'),'210px');
 f.trigger.getBoundingClientRect=()=>({left:910,right:948,top:735,bottom:775});
 f.listeners.get('document:scroll')();
 f.flush();
 assert.equal(f.rules[0].style.getPropertyValue('left'),'881px');
 assert.equal(f.rules[0].style.getPropertyValue('top'),'608px');
 stop();
 assert.equal(f.rules.length,0);
 assert.equal(f.listeners.size,0);
});
