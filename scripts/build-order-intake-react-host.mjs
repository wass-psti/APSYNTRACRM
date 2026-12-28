import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';
import {sharedReactRuntimePlugin} from './react-shared-runtime-plugin.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const output=resolve(root,'frontend/apps/OrderIntake/ui/generated');
await build({configFile:false,plugins:[sharedReactRuntimePlugin({runtimeImportPath:'../../../../vendor/react-runtime.js'})],root,base:'./',logLevel:'warn',
 define:{'process.env.NODE_ENV':JSON.stringify('production')},
 build:{lib:{entry:resolve(root,'frontend/apps/OrderIntake/ui/mount.js'),formats:['es'],fileName:'order-intake-react-host'},
  outDir:output,emptyOutDir:true,minify:'oxc',sourcemap:false,target:'es2022',
  rolldownOptions:{output:{codeSplitting:false}}}});
const bundle=readFileSync(resolve(output,'order-intake-react-host.js'),'utf8');
assert.match(bundle,/mountOrderIntakeHost/);
assert.match(bundle,/data-oi-react-table/);
assert.match(bundle,/data-oi-react-dashboard/);
assert.doesNotMatch(bundle,/\bprocess\s*\.\s*env\b/);
assert.doesNotMatch(bundle,/\b(?:from|import)\s*["'](?:react|react-dom|scheduler)(?:\/[^"']*)?["']/);
console.log(JSON.stringify({bundle:'order-intake-react-host.js',bytes:Buffer.byteLength(bundle)}));
