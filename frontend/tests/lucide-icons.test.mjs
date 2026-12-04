import test from 'node:test';
import assert from 'node:assert/strict';
import {LUCIDE_ICON_NAMES,LUCIDE_SEMANTIC_ICONS,lucideNodes,lucideMarkup,lucideSvgMarkup,lucideSvgElement,lucideSemanticIconName} from '../lucide-icons.js';
import {readFileSync} from 'node:fs';
import {oiIcon,ORDER_INTAKE_ICON_NAMES} from '../order-intake-icons.js';
import {lucideIconNodes} from '../action-menu-experience.js';

test('shared Lucide registry preserves the Order Intake icon contract and exposes the extended icon set',()=>{
 assert.ok(LUCIDE_ICON_NAMES.length>=100);
 assert.deepEqual(ORDER_INTAKE_ICON_NAMES,LUCIDE_ICON_NAMES);
 for(const name of LUCIDE_ICON_NAMES){
  assert.ok(lucideNodes(name).length>0,name);
  assert.ok(oiIcon(name).endsWith(lucideMarkup(name)+'</svg>'),name);
  assert.match(oiIcon(name),/aria-hidden="true" focusable="false"/);
 }
});

test('compatible global action icons consume canonical geometry',()=>{
 for(const [action,canonical] of Object.entries({x:'x',users:'users','columns-3':'columns-3','check-square':'square-check'})){
  assert.deepEqual(lucideIconNodes(action),lucideNodes(canonical));
 }
 assert.deepEqual(lucideIconNodes('ellipsis-vertical').map(([,attrs])=>attrs.r),[1.5,1.5,1.5]);
});

test('registry lookups return independent node copies and ignore unknown names',()=>{
 const nodes=lucideNodes('x');
 nodes[0][1].d='changed';
 assert.notEqual(lucideNodes('x')[0][1].d,'changed');
 for(const name of ['__proto__','constructor','<script>','not-an-icon']){
  assert.deepEqual(lucideNodes(name),[]);
  assert.equal(lucideMarkup(name),'');
  assert.equal(oiIcon(name),'');
 }
});

test('semantic aliases resolve to canonical shared icon shapes',()=>{
 for(const [alias,canonical] of Object.entries(LUCIDE_SEMANTIC_ICONS)){
  assert.equal(lucideSemanticIconName(alias),canonical,alias);
  assert.ok(lucideNodes(alias).length>0,alias);
 }
 for(const name of ['menu','arrow-up-down','crown','clipboard-list','chart-no-axes-column-increasing','shield-check']){
  assert.ok(lucideNodes(name).length>0,name);
  assert.match(lucideSvgMarkup(name),new RegExp('data-lucide="'+name+'"'));
 }
 assert.equal(lucideSvgMarkup('not-an-icon'),'');
});

test('shared SVG renderers preserve consistent geometry and accessible defaults',()=>{
 const markup=lucideSvgMarkup('search',{size:16,className:'test-icon'});
 assert.match(markup,/width="16" height="16"/);
 assert.match(markup,/viewBox="0 0 24 24"/);
 assert.match(markup,/stroke="currentColor"/);
 assert.match(markup,/aria-hidden="true" focusable="false"/);
 assert.match(markup,/class="test-icon"/);
 const nodes=[];
 const document={
  createElementNS(_namespace,tag){
   return {
    tag,attributes:{},children:[],
    setAttribute(name,value){this.attributes[name]=value;},
    append(node){this.children.push(node);}
   };
  }
 };
 const svg=lucideSvgElement('close',{document,size:16});
 assert.equal(svg.tag,'svg');
 assert.equal(svg.attributes['data-lucide'],'x');
 assert.equal(svg.attributes.width,'16');
 assert.equal(svg.attributes['aria-hidden'],'true');
 assert.ok(svg.children.length>0);
 assert.equal(lucideSvgElement('not-an-icon',{document}),null);
});

test('global shell and INTRACOM React consume the shared Lucide definitions',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const sidebar=readFileSync(new URL('../sidebar-visuals.js',import.meta.url),'utf8');
 const mobile=readFileSync(new URL('../mobile-home.js',import.meta.url),'utf8');
 const intracom=readFileSync(new URL('../apps/Intracom/ui/components.js',import.meta.url),'utf8');
 assert.match(app,/lucideSvgMarkup/);
 assert.match(sidebar,/lucideSvgMarkup/);
 assert.match(mobile,/lucideSvgMarkup/);
 assert.match(intracom,/lucideNodes\(name\)/);
 assert.match(intracom,/lucideSemanticIconName\(name\)/);
 assert.doesNotMatch(intracom,/iconDefinitions/);
});
