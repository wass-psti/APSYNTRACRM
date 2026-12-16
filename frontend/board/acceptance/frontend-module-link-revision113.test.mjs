import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {renderColumnHeaderMenu,renderColumnHeaderSort} from '../presentation/column-header-menu.js';

// Link the actual static application dependency graph without running browser
// code or accessing the signed backend. Syntax checks alone miss absent exports.
test('all static frontend imports resolve and named exports link',()=>{
 const entry=new URL('../../app.js',import.meta.url).href;
 const code=`import vm from 'node:vm';import fs from 'node:fs';import {fileURLToPath} from 'node:url';const cache=new Map();function load(url){if(cache.has(url))return cache.get(url);const mod=new vm.SourceTextModule(fs.readFileSync(fileURLToPath(url),'utf8'),{identifier:url});cache.set(url,mod);return mod;}const main=load(${JSON.stringify(entry)});await main.link((specifier,ref)=>load(new URL(specifier,ref.identifier).href));console.log('Linked',cache.size,'modules');`;
 const result=spawnSync(process.execPath,['--experimental-vm-modules','--input-type=module','-e',code],{encoding:'utf8',timeout:30000});
 assert.equal(result.status,0,result.error?.message||result.stderr);assert.match(result.stdout,/Linked \d+ modules/);
});
test('restored menu preserves host action contract and signed capability guards',()=>{
 const html=renderColumnHeaderMenu({type:'formula',editableCustom:true,canAdd:true,tiles:'<button data-board-quick-type="status">Status</button>'});
 assert.match(html,/data-mb109-action="configure"><svg[^>]*><circle cx="12" cy="12" r="9"/);
 assert.match(html,/Customize Formula column/);assert.match(html,/data-board-quick-type="status"/);
 assert.match(html,/aria-disabled="true"[^>]*><span>Column only/);
 assert.match(renderColumnHeaderMenu({type:'formula',editableCustom:false}),/data-mb109-action="configure" aria-disabled="true"/);
 assert.match(renderColumnHeaderSort('record','asc'),/data-mb109-sort="clear"/);
});
test('column menu uses the exact existing Board options gear path',()=>{
 const source=readFileSync(new URL('../presentation/board-options.js',import.meta.url),'utf8');
 const gear=source.match(/settings:'([^']+)'/)[1];
 assert.ok(renderColumnHeaderMenu().includes(gear));
});
