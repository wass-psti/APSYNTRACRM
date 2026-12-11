import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';
import tailwindcss from '@tailwindcss/vite';
const root=fileURLToPath(new URL('../',import.meta.url));
const output=resolve(root,'frontend/apps/FundTracker/ui/generated');
await build({configFile:false,plugins:[tailwindcss()],root,base:'./',logLevel:'warn',
 define:{'process.env.NODE_ENV':JSON.stringify('production')},
 build:{lib:{entry:resolve(root,'frontend/apps/FundTracker/ui/mount.js'),formats:['es'],fileName:'fund-tracker-react-host'},
 outDir:output,emptyOutDir:true,cssCodeSplit:false,minify:'oxc',sourcemap:false,target:'es2022',rolldownOptions:{output:{codeSplitting:false}}}});
const bundle=readFileSync(resolve(output,'fund-tracker-react-host.js'),'utf8');
assert.match(bundle,/mountFundTrackerHost/);
assert.match(bundle,/data-frt-react-table/);
assert.match(bundle,/mountFundTrackerWizardProgress/);
assert.match(bundle,/data-frt-wizard-react/);
assert.match(bundle,/mountFundTrackerVoucherNavigation/);
assert.match(bundle,/data-frt-voucher-react/);
assert.match(bundle,/data-app-icon/);
assert.match(bundle,/data-slot/);
const css=readFileSync(resolve(output,'fund-tracker-react-host.css'),'utf8');
assert.match(css,/frt-ui-filters/);
assert.match(css,/frt-wizard-summary/);
assert.match(css,/--tw-/);
assert.doesNotMatch(bundle,/\bprocess\s*\.\s*env\b/);
assert.doesNotMatch(bundle,/\b(?:from|import)\s*["'](?:react|react-dom|scheduler)(?:\/[^"']*)?["']/);
console.log(JSON.stringify({bundle:'fund-tracker-react-host.js',bytes:Buffer.byteLength(bundle)}));
