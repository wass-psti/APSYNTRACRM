/** Trial only: build the existing entry against a loopback fixture without writing to the repo. */
import {dirname,extname,relative,resolve,sep} from 'node:path';
import {build} from 'vite';

export async function buildDisposableClockBundle({root,config,externalConfig=null,decorateHost,decorateNative}){
 const configId=resolve(root,'frontend/config.js');
 const appId=resolve(root,'frontend/app.js');
 const nativeId=resolve(root,'frontend/time-tracker-native.js');
 const marker='\0disposable-clock-config';
 const result=await build({
  root,configFile:false,base:'./',publicDir:false,logLevel:'error',
  plugins:[{
   name:'disposable-clock-fixture-config',enforce:'pre',
   resolveId(source,importer){
    const path=source.split('?')[0];
    if(!importer||!path.startsWith('.'))return;
    const resolved=resolve(dirname(importer.split('?')[0]),path);
    if(resolved===configId)return externalConfig?{id:externalConfig,external:true}:marker;
    // Keep the separately packaged application hosts as independently versioned
    // assets, not nested inside the shared startup bundle.
    if(externalConfig&&resolved.startsWith(resolve(root,'frontend')+sep)&&
       /(?:\/generated\/|\/inventory-generated\/).+\.m?js$/.test(resolved)){
     const original='/APSYNTRACRM/'+relative(root,resolved).split(sep).join('/');
     return {id:original+source.slice(path.length),external:true};
    }
   },
   load(id){if(id===marker)return config;},
   transform(code,id){
    const path=id.split('?')[0];
    let result=path===appId?decorateHost(code):path===nativeId&&decorateNative?decorateNative(code):code;
    if(externalConfig&&path.startsWith(resolve(root,'frontend')+sep)&&result.includes('import.meta.url')){
     // Host loaders still resolve their public assets from their original module URLs.
     const original='/APSYNTRACRM/'+relative(root,path).split(sep).join('/');
     result=result.replaceAll('import.meta.url','new URL('+JSON.stringify(original)+',globalThis.location.origin).href');
    }
    return result===code?undefined:result;
   }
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
