/** Reports exact static URL identities and equivalent duplicate source paths. No runtime timing inference. */
import fs from 'node:fs';
import {brotliCompressSync,constants} from 'node:zlib';
import ts from 'typescript';
const root=new URL('https://localhost/APSYNTRACRM/');
const path=u=>decodeURIComponent(u.pathname.slice(root.pathname.length));
const seen=new Map(), parent=new Map(), parsed=new Map();
function visit(u,p){
 if(u.origin!==root.origin||!u.pathname.startsWith(root.pathname)||!/[.]m?js$/.test(u.pathname))return;
 const k=u.pathname+u.search;
 if(p){if(!parent.has(k))parent.set(k,new Set());parent.get(k).add(p);}
 if(seen.has(k))return;
 const file=path(u);if(!fs.existsSync(file)){seen.set(k,{file,missing:true});return;}
 let node=parsed.get(file);
 if(!node){const bytes=fs.readFileSync(file);const ast=ts.createSourceFile(file,bytes.toString('utf8'),ts.ScriptTarget.Latest,true);
 const imports=ast.statements.filter(n=>(ts.isImportDeclaration(n)||ts.isExportDeclaration(n))&&n.moduleSpecifier&&ts.isStringLiteral(n.moduleSpecifier)&&n.moduleSpecifier.text.startsWith('.')).map(n=>n.moduleSpecifier.text);
 node={file,raw:bytes.length,br:brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:4}}).length,imports};parsed.set(file,node);}
 seen.set(k,node);
 for(const imp of node.imports)visit(new URL(imp,u),k);
}
for(const [,s] of fs.readFileSync('index.html','utf8').matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g))visit(new URL(s,root),null);
const byFile=new Map();for(const [k,row] of seen){if(!byFile.has(row.file))byFile.set(row.file,[]);byFile.get(row.file).push(k);}
const duplicates=[...byFile].filter(([,keys])=>keys.length>1).map(([file,keys])=>({file,extraBrotli:(keys.length-1)*seen.get(keys[0]).br,variants:keys.map(k=>({key:k,parents:[...(parent.get(k)||[])]}))})).sort((a,b)=>b.extraBrotli-a.extraBrotli);
const rows=[...seen.values()];console.log(JSON.stringify({urlCount:rows.length,uniquePaths:byFile.size,rawBytes:rows.reduce((n,r)=>n+(r.raw??0),0),brotliBytes:rows.reduce((n,r)=>n+(r.br??0),0),duplicates,missing:rows.filter(r=>r.missing).map(r=>r.file)},null,2));
