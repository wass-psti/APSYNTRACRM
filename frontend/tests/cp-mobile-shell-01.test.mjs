/** CP-MOBILE-SHELL-01 — phone shell, install files and the board's phone layout. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {boardTable,PHONE_NAME_WIDTH,PHONE_ROW_HEIGHT} from '../board/presentation/presentation.js';
import {boardWindowSlice} from '../board/presentation/window.js';
import {textClass,parseColor} from '../dark-adapter.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8'),html=read('../index.html');
const themeScript=read('startup-theme.js');
const run=({userAgent='',platform='',maxTouchPoints=0,theme='light'}={})=>{
 const metas={viewport:{content:'width=device-width'},'theme-color':{content:'',setAttribute(_,v){this.content=v;}}},root={dataset:{}};
 new Function('document','localStorage','navigator','MutationObserver',themeScript)({documentElement:root,querySelector:q=>metas[q.match(/name="([^"]+)"/)[1]]},{getItem:()=>theme},{userAgent,platform,maxTouchPoints},undefined);
 return {view:metas.viewport.content,bar:metas['theme-color'].content};
};
test('only iPhone and iPad stop the zoom on tapping a field; Android keeps pinch zoom',()=>{
 assert.match(run({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0)'}).view,/maximum-scale=1$/);
 assert.match(run({platform:'MacIntel',maxTouchPoints:5}).view,/maximum-scale=1$/);
 assert.doesNotMatch(run({userAgent:'Mozilla/5.0 (Linux; Android 16)'}).view,/maximum-scale/);
 assert.doesNotMatch(run({platform:'MacIntel'}).view,/maximum-scale/);
 assert.doesNotMatch(html,/user-scalable=no|maximum-scale/);
});
test('the status bar follows the theme',()=>{
 assert.equal(run({theme:'dark'}).bar,'#161a21');assert.equal(run().bar,'#ffffff');
});
test('the CRM can be installed from the browser, and opens as its own app',()=>{
 const manifest=JSON.parse(read('manifest.json'));
 assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'../');assert.equal(manifest.scope,'../');
 assert.ok(manifest.icons.some(icon=>icon.purpose==='maskable'));
 for(const icon of manifest.icons)assert.ok(existsSync(new URL('../'+icon.src.slice(2),import.meta.url)),icon.src);
 assert.match(html,/<link rel="manifest" href="\.\/frontend\/manifest\.json"\/>/);assert.match(html,/rel="apple-touch-icon"/);assert.match(html,/viewport-fit=cover/);
});
test('a phone narrows the name column and heightens rows on screen only',()=>{
 const layout={widths:{record:360,status:150},order:['record','status'],hidden:[]},columns=[{key:'record',title:'Item'},{key:'status',title:'Status'}];
 const table=phone=>boardTable({columns,rows:[{itemId:'a',cells:{record:'A',status:'B'}}],layout,teamDesign:true,virtualize:false,viewOptions:{phone}});
 const width=markup=>Number(markup.match(/data-column-key="record" width="(\d+)"/)[1]);
 assert.ok(width(table(false))>PHONE_NAME_WIDTH);assert.equal(width(table(true)),PHONE_NAME_WIDTH);
 assert.match(table(true),/data-mb-phone-rows/);assert.doesNotMatch(table(false),/data-mb-phone-rows/);
 const css=read('board/presentation/board-views.css');assert.ok(css.includes('height: '+PHONE_ROW_HEIGHT+'px !important'));
 const slice=boardWindowSlice(300,4400,800,PHONE_ROW_HEIGHT);assert.equal(slice.above,slice.start*PHONE_ROW_HEIGHT);
});
test('the bottom bar is on every page but Chatroom',()=>{
 const js=read('mobile-home.js'),route=new RegExp(js.match(/FULL_SCREEN_ROUTES = \/(.+)\/;/)[1]);
 assert.ok(route.test('#/chatroom')&&route.test('#/chatroom/x'));for(const path of ['#/boards','#/fueltrans','#/intracom','#/chatrooms'])assert.ok(!route.test(path),path);
});
test('dark mode lightens every coloured text that would fall under 4.5:1',()=>{
 const lum=([r,g,b])=>[r,g,b].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0),surface=lum([22,24,28]);
 for(const rgb of [[49,93,230],[82,103,190],[37,99,235],[152,97,0],[38,124,112],[28,122,103]]){
  assert.ok((lum(rgb)+.05)/(surface+.05)<4.5);assert.match(textClass(parseColor('rgb('+rgb+')')),/^aps-dk-c-/);}
 assert.equal(textClass(parseColor('rgb(94, 224, 143)')),null,'text that is light enough is kept');
});
