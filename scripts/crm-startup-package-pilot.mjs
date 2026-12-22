import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import {rolldown} from 'rolldown';
import {addStartupProbe} from './lib/crm-startup-timing.mjs';
import {addMaterialSaveProbe} from './lib/material-save-probe.mjs';
const {parse}=createRequire(import.meta.url)('acorn');
const repo=process.cwd();
const target=process.env.CRM_STARTUP_OUTPUT;
if(!target)throw Error('Explicit disposable package output directory required');
const loader='async function loadBoard(boardId,tab,draftType=null,draftEditId=null,nativeContext=null){';
const origin='https://package.invalid', base=origin+'/APSYNTRACRM/';
const roots=[...readFileSync(repo+'/index.html','utf8').matchAll(/<script\b(?=[^>]*type=["']module["'])[^>]*src=["']([^"']+)/g)].map(m=>new URL(m[1],base).pathname+new URL(m[1],base).search);
const info=new Map(), unavailable=new Set();
function scan(id){
 if(info.has(id))return info.get(id);
 const p=repo+new URL(id,origin).pathname.slice('/APSYNTRACRM'.length);
 const r={code:'',deps:[],async:[],asyncLiterals:[],computed:false,meta:false}; info.set(id,r);
 if(!existsSync(p)){unavailable.add(id);return r;}
 r.code=readFileSync(p,'utf8');
 if(process.env.CRM_STARTUP_PROFILE==='1'){
  const relativePath=new URL(id,origin).pathname.slice('/APSYNTRACRM'.length);
  r.code=addMaterialSaveProbe(relativePath,addStartupProbe(relativePath,r.code));
  if(relativePath==='/frontend/app.js'){
   if(r.code.split(loader).length!==2)throw Error('Unexpected Board loader boundary');
   r.code=r.code.replace(loader,loader+'\n globalThis.mrhLegacyEntryCalls.push({boardId,tab});');
  }
 }
 const ast=parse(r.code,{sourceType:'module',ecmaVersion:'latest',allowHashBang:true});
 const url=s=>{const u=new URL(s,origin+id);return u.pathname+u.search;};
 r.deps=ast.body.filter(n=>['ImportDeclaration','ExportAllDeclaration','ExportNamedDeclaration'].includes(n.type)&&n.source?.value.startsWith('.')).map(n=>url(n.source.value));
 function walk(n){
  if(!n||typeof n!=='object')return;
  if(n.type==='ImportExpression'){
   if(n.source.type==='Literal'&&typeof n.source.value==='string'&&n.source.value.startsWith('.')){const original=url(n.source.value);r.async.push(original);r.asyncLiterals.push([n.source.start,n.source.end,original]);}
   else r.computed=true;
  }
  if(n.type==='MetaProperty'&&n.meta.name==='import'&&n.property.name==='meta')r.meta=true;
  for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);
 }
 walk(ast);
 return r;
}
function graph(entries,includeAsync=false,seen=new Set()){
 for(const id of entries){
  if(seen.has(id))continue;
  seen.add(id);
  const m=scan(id);
  graph(includeAsync?[...m.deps,...m.async]:m.deps,includeAsync,seen);
 }
 return seen;
}
const eager=graph(roots);
const everything=graph(roots,true);
const dynamicRoots=[...everything].flatMap(id=>scan(id).async);
const originalRoots=[...roots.slice(1),...dynamicRoots,...[...eager].filter(id=>{const x=scan(id);return x.meta||x.computed;})];
const raw=graph(originalRoots,true);
const bundledRoots=roots.filter(id=>!raw.has(id));
if(!bundledRoots.includes(roots[0]))throw Error('Cannot package core app');
const retained=[...eager].filter(x=>raw.has(x));
const movable=[...eager].filter(x=>!raw.has(x));
const plugin={
 name:'source-conservative-packaging',
 resolveId(source, importer, meta){
  if(source.startsWith('/APSYNTRACRM/'))return {id:source,external:raw.has(source)};
  if(!importer||!source.startsWith('.'))return {id:source,external:true};
  const u=new URL(source,origin+importer); const id=u.pathname+u.search;
  return {id,external:raw.has(id)||meta.kind==='dynamic-import'};
 },
 load(id){if(!info.has(id))throw Error('untracked source '+id);const parsed=info.get(id);if(parsed.meta||parsed.computed)throw Error('unsafe relocation '+id);return parsed.asyncLiterals.slice().reverse().reduce((code,[start,end,original])=>code.slice(0,start)+JSON.stringify(original)+code.slice(end),parsed.code);},
};
mkdirSync(target,{recursive:true});
const b=await rolldown({input:Object.fromEntries(bundledRoots.map(v=>['startup-'+roots.indexOf(v),v])),plugins:[plugin],treeshake:false});
const res=await b.write({dir:target,format:'esm',entryFileNames:'[name]-[hash].js',chunkFileNames:'shared-[hash].js',minify:{compress:false,mangle:false,codegen:true}});
const total=ls=>[ls.length,ls.reduce((n,s)=>n+Buffer.byteLength(s),0),ls.reduce((n,s)=>n+gzipSync(s).length,0)];
const stats={eager:[...eager].length,movable:movable.length,baseline:total([...eager].map(x=>scan(x).code)),raw:total(retained.map(x=>scan(x).code)),packaged:total(res.output.map(x=>x.code)),entries:res.output.filter(x=>x.isEntry).map(x=>[x.name,x.fileName]),asyncClosure:raw.size,unavailable:[...unavailable].map(x=>x.split('?')[0])};
writeFileSync(target+'/manifest.json',JSON.stringify(stats,null,2)+'\n');
console.log(JSON.stringify(stats,null,2));
