import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'vite';

const root=process.cwd();
const entry=resolve(root,'frontend/apps/TradeLink/ui/mount.js');
const outDir=resolve(root,'frontend/apps/TradeLink/ui/generated');
const outputFile=resolve(outDir,'tradelink-react-host.js');

await build({
 configFile:false,
 root,
 base:'./',
 build:{
  target:'es2022',
  minify:'oxc',
  sourcemap:false,
  lib:{
   entry,
   formats:['es'],
   fileName:'tradelink-react-host'
  },
  outDir,
  emptyOutDir:true,
  cssCodeSplit:false,
  rolldownOptions:{
   output:{inlineDynamicImports:true}
  }
 }
});

const bundle=readFileSync(outputFile,'utf8');
assert.ok(bundle.length>0,'TradeLink React host bundle must not be empty');
assert.match(bundle,/tradelink-document-revision-open/);
assert.match(bundle,/tradelink-document-revision-print/);
assert.match(bundle,/Philippine Standard Time/);
assert.match(bundle,/Revision history/);
assert.doesNotMatch(bundle,/from\s*['"]react['"]/,
 'React must be bundled into the standalone TradeLink host artifact');

console.log(JSON.stringify({
 artifact:'frontend/apps/TradeLink/ui/generated/tradelink-react-host.js',
 bytes:Buffer.byteLength(bundle),
 sha256:createHash('sha256').update(bundle).digest('hex')
}));
