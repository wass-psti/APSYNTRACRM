/** CP-PERF-THEME-01 — the same speed in light and dark. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css=readdirSync(new URL('..',import.meta.url),{recursive:true}).map(String).filter(f=>f.endsWith('.css')&&!/generated|bundle|Paseo|crm-complete-design-system|board-uiverse-overhaul/.test(f));
/** The compound selector that each `:has()` sits on. */
function anchors(text){
 const out=[];let at=-1;text=text.replace(/\/\*[\s\S]*?\*\//g,'');
 while((at=text.indexOf(':has(',at+1))>=0){let depth=0,i=at-1;for(;i>=0;i--){const c=text[i];if(c===')'||c===']')depth++;else if(c==='('||c==='['){if(!depth)break;depth--;}else if(!depth&&/[\s>+~,{}]/.test(c))break;}out.push(text.slice(i+1,at));}
 return out;
}
const OUTER=/(?:#app|\.shell|\.main|\.main-content|\.aps-board-shell|\.tt-native|\.tt-application|\.board-table-custom|\.board-group-panel|\.board-group-scroll|\.mb-board-grid)(?![\w-])|^(?:html|body)(?![\w-])/;
test('no stylesheet puts :has() on an outer container',()=>{
 assert.ok(css.length>80);const found=[];
 for(const file of css)for(const anchor of anchors(read(file)))if(OUTER.test(anchor.replace(/:not\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g,'')))found.push(file+': '+anchor);
 assert.deepEqual(found,[],'add a mark in page-marks.js instead');
});
test('every page mark used by a stylesheet is kept by page-marks.js or the board renderer',()=>{
 const js=read('page-marks.js')+read('board/presentation/presentation.js')+read('board/presentation/horizontal-rail.js'),all=css.map(read).join('\n');
 for(const name of ['on-boards','column-menu-open','teams-subdialog-open','has-settings','has-rail','has-sidebar-resize','mb-board-live','hosts-fueltrans','hosts-evaluation','is-app-loading','tt-log-reference-open','tt-employees-open','has-log-reference','mb-rail-shown','mb-end-column','mb-header-sorts','mb-summaries']){
  assert.ok(all.includes('.'+name),name+' is styled');assert.ok(js.includes(name),name+' is set');}
 assert.match(all,/\[data-open-app="order-intake"\]/);assert.match(js,/'data-open-app'/);
 assert.match(read('app.js'),/\n syncPageMarks\(root\);\n/);assert.match(read('app.js'),/\nstartPageMarks\(root\);\n/);
});
test('the dark adapter reads before it writes, leaves board tables alone and keeps icons legible',()=>{
 const js=read('dark-adapter.js'),run=js.slice(js.indexOf(' function run(limitMs){'),js.indexOf(' function schedule(){'));
 assert.ok(run.indexOf('classify(el)')<run.indexOf('classList.add(...names)'));
 assert.equal(run.match(/classList\.add/g).length,1);
 assert.match(js,/\.mb-board-live \.board-table-custom'/);
 assert.match(js,/style\.stroke===style\.color\?null/);
});
