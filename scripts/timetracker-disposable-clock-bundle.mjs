/** Trial only: build the existing entry against a loopback fixture without writing to the repo. */
import {dirname,extname,resolve} from 'node:path';
import {build} from 'vite';

export async function buildDisposableClockBundle({root,config,externalConfig=null,decorateHost}){
 const configId=resolve(root,'frontend/config.js');
 const appId=resolve(root,'frontend/app.js');
 const marker='\0disposable-clock-config';
 const result=await build({
  root,configFile:false,base:'./',publicDir:false,logLevel:'error',
  plugins:[{
   name:'disposable-clock-fixture-config',enforce:'pre',
   resolveId(source,importer){
    const path=source.split('?')[0];
    if(importer&&path.startsWith('.')&&resolve(dirname(importer.split('?')[0]),path)===configId)
     return externalConfig?{id:externalConfig,external:true}:marker;
   },
   load(id){if(id===marker)return config;},
   transform(code,id){if(id.split('?')[0]===appId)return decorateHost(code);}
  }],
  build:{write:false,emptyOutDir:false,reportCompressedSize:false,minify:'oxc',
   rollupOptions:{input:resolve(root,'index.html')}}
 });
 const files=new Map();
 for(const output of [result].flat())for(const item of output.output??[]){
  const path='/'+item.fileName,kind=extname(path);
  const body=item.type==='asset'?item.source:item.code;
  files.set(path,{body,type:kind==='.js'?'text/javascript':kind==='.css'?'text/css':
   kind==='.html'?'text/html':'application/octet-stream'});
 }
 const html=files.get('/index.html');
 if(typeof html?.body!=='string')throw Error('Trial bundle does not contain its HTML entry');
 return {html:html.body,files};
}
