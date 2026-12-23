/** Disposable Vite experiment. Existing source files, CSP and generated app hosts stay unchanged. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve,relative,dirname,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {brotliCompressSync,constants} from 'node:zlib';
import ts from 'typescript';
import {build} from 'vite';

const entryNames=['app','monday-inspired-ui','mobile-home'];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const versionedPath=id=>id.split('?')[0].split('#')[0];
const suffix=id=>id.slice(versionedPath(id).length);
const slash=s=>s.split(sep).join('/');
const within=(file,root)=>file.startsWith(root+sep);

// Vite chunks are emitted one level below frontend/. A source module's old
// URL is still the base for its CSS, images and generated signed React hosts.
// Rewrite only real import.meta.url expressions, not strings or comments.
export function preserveSourceModuleUrl(code,id,frontend){
 const file=versionedPath(id);
 if(!within(file,frontend)||!code.includes('import.meta'))return code;
 const ast=ts.createSourceFile(file,code,ts.ScriptTarget.Latest,true);
 const replacements=[];
 const url=JSON.stringify('../'+slash(relative(frontend,file))+suffix(id));
 function visit(node){
  if(ts.isPropertyAccessExpression(node)&&node.name.text==='url'&&
    ts.isMetaProperty(node.expression)&&node.expression.keywordToken===ts.SyntaxKind.ImportKeyword&&node.expression.name.text==='meta'){
   replacements.push([node.getStart(ast),node.end,'new globalThis.URL('+url+',import.meta.url).href']);
  }
  ts.forEachChild(node,visit);
 }
 visit(ast);
 for(const [start,end,value] of replacements.reverse())code=code.slice(0,start)+value+code.slice(end);
 return code;
}

export function replaceStartupEntries(html,entries){
 for(const name of entryNames){
  const marker=new RegExp('(<script\\b[^>]*\\bsrc=")\\./frontend/'+name.replaceAll('-','\\-')+'\\.js(?:\\?[^"]*)?(")','g');
  const hits=[...html.matchAll(marker)];
  assert.equal(hits.length,1,'Expected one module entry: '+name);
  assert.match(entries[name],new RegExp('^'+name+'-[A-Za-z0-9_-]+\\.js$'));
  html=html.replace(marker,'$1./frontend/crm-startup-generated/'+entries[name]+'$2');
 }
 return html;
}

export async function buildStartupBundle({root,probeSource=null}={}){
 const frontend=resolve(root,'frontend'),outDir=resolve(frontend,'crm-startup-generated');
 const inputs=Object.fromEntries(entryNames.map(name=>[name,resolve(frontend,name+'.js')]));
 const externalIds=new Set(),sourceIds=new Set();
 const plugin={
  name:'crm-startup-source-identity',
  enforce:'pre',
  resolveId(source,importer){
   if(!importer||!source.startsWith('.'))return null;
   const parent=versionedPath(importer);
   if(!isAbsolute(parent)||!within(parent,frontend))return null;
   const file=resolve(dirname(parent),versionedPath(source));
   if(!within(file,frontend)||!/[.]m?js$/.test(file))return null;
   const rel=slash(relative(frontend,file));
   // Config is supplied by the same origin at runtime, never compiled into a
   // test artifact. Independent app hosts retain their exact URL and bytes.
   if(rel==='config.js'||rel.split('/').includes('generated')||rel.startsWith('inventory-generated/')){
    const id='../'+rel+suffix(source);externalIds.add(id);return {id,external:true};
   }
   assert.ok(existsSync(file),'Missing browser module: '+rel);
   return file+suffix(source);
  },
  load(id){
   const file=versionedPath(id);
   if(!within(file,frontend)||!/[.]m?js$/.test(file)||!existsSync(file))return null;
   sourceIds.add(slash(relative(frontend,file))+suffix(id));
   let code=readFileSync(file,'utf8');
   if(probeSource)code=probeSource('/frontend/'+slash(relative(frontend,file)),code);
   return preserveSourceModuleUrl(code,id,frontend);
  }
 };
 const result=await build({configFile:false,root,publicDir:false,base:'./',logLevel:'warn',plugins:[plugin],
  build:{outDir,emptyOutDir:true,sourcemap:false,minify:'oxc',target:'es2022',modulePreload:false,
   rollupOptions:{input:inputs,preserveEntrySignatures:'strict',output:{
    entryFileNames:'[name]-[hash].js',chunkFileNames:'chunk-[hash].js',assetFileNames:'asset-[hash][extname]'
   }}}});
 const outputs=(Array.isArray(result)?result:[result]).flatMap(bundle=>bundle.output??[]);
 const entries={};for(const chunk of outputs)if(chunk.type==='chunk'&&chunk.isEntry&&entryNames.includes(chunk.name))entries[chunk.name]=chunk.fileName;
 assert.deepEqual(Object.keys(entries).sort(),[...entryNames].sort());
 const byName=new Map(outputs.filter(x=>x.type==='chunk').map(x=>[x.fileName,x]));
 const staticNames=new Set();
 const walk=name=>{if(staticNames.has(name)||!byName.has(name))return;staticNames.add(name);for(const dep of byName.get(name).imports)walk(dep);};
 Object.values(entries).forEach(walk);
 const files=readdirSync(outDir).sort().map(name=>{
  assert.match(name,/^[A-Za-z0-9_.-]+$/);const content=readFileSync(resolve(outDir,name));
  return {name,sha256:hash(content),bytes:content.length,brotli:brotliCompressSync(content,{params:{[constants.BROTLI_PARAM_QUALITY]:4}}).length,static:staticNames.has(name)};
 });
 const html=replaceStartupEntries(readFileSync(resolve(root,'index.html'),'utf8'),entries);
 const workspaceFile=resolve(frontend,'tradelink-draft-workspace.js');
 const tradeLinkWorkspaceChunks=outputs.filter(chunk=>chunk.type==='chunk'&&Object.keys(chunk.modules).some(id=>versionedPath(id)===workspaceFile)).map(chunk=>chunk.fileName).sort();
 assert.ok(tradeLinkWorkspaceChunks.length>0&&tradeLinkWorkspaceChunks.every(name=>staticNames.has(name)),'TradeLink startup code must remain represented in exact main graph');
 const workspaceSourceSha256=hash(readFileSync(workspaceFile));
 const manifest={entries,files,tradeLinkWorkspaceChunks,workspaceSourceSha256,staticChunks:staticNames.size,sourceModuleIdentities:sourceIds.size,externalIds:[...externalIds].sort(),
  staticBrotli:files.filter(x=>x.static).reduce((n,x)=>n+x.brotli,0)};
 writeFileSync(resolve(outDir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 return {html,outDir,manifest};
}
