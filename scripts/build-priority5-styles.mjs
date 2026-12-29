/** Deterministic CSS concatenation; supports optional --minify production artifact. */
import {readFileSync,writeFileSync} from 'node:fs';
import {STYLE_SOURCES,STYLE_BUNDLE} from './priority5-style-manifest.mjs';
import {minifyCss} from './minify-css.mjs';
const header='/* APSYNTRA CRM CSS delivery bundle. Generated; run node scripts/build-priority5-styles.mjs */\n';
const minBundle=STYLE_BUNDLE.replace(/\.css$/,'.min.css');
export function generateStyleBundle(){
 return header+STYLE_SOURCES.map(path=>'/* '+path+' */\n'+
  readFileSync(path,'utf8')+'\n').join('').trimEnd()+'\n';
}
export function generateMinifiedStyleBundle(){
 return header+minifyCss(generateStyleBundle());
}
const output=generateStyleBundle();
if(process.argv[1]?.endsWith('build-priority5-styles.mjs')){
 if(process.argv.includes('--minify')){
  const minified=generateMinifiedStyleBundle();
  writeFileSync(minBundle,minified);
  const rawBytes=Buffer.byteLength(output);
  const minBytes=Buffer.byteLength(minified);
  const savedPct=(((rawBytes-minBytes)/rawBytes)*100).toFixed(1);
  console.log('CSS_BUNDLE_MINIFIED: '+STYLE_SOURCES.length+' files, '+minBytes+' bytes (was '+rawBytes+' bytes, -'+savedPct+'%)');
 }else if(process.argv.includes('--check')){
  const actual=readFileSync(STYLE_BUNDLE,'utf8');
  if(actual!==output){
   let offset=0;
   while(offset<Math.min(actual.length,output.length)&&actual[offset]===output[offset])offset++;
   console.error('FAIL: generated style bundle differs from manifest sources');
   console.error(JSON.stringify({
    expectedBytes:Buffer.byteLength(output),
    actualBytes:Buffer.byteLength(actual),
    firstDifference:offset,
    expected:output.slice(Math.max(0,offset-80),offset+160),
    actual:actual.slice(Math.max(0,offset-80),offset+160)
   }));
   process.exitCode=1;
  }else console.log('CSS_BUNDLE_UP_TO_DATE: '+STYLE_SOURCES.length+' files, '+Buffer.byteLength(output)+' bytes');
 }else{
  writeFileSync(STYLE_BUNDLE,output);
  console.log('CSS_BUNDLE_BUILT: '+STYLE_SOURCES.length+' files, '+Buffer.byteLength(output)+' bytes');
 }
}
