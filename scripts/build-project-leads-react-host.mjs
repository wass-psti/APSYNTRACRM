import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {build} from "vite";
import {sharedReactRuntimePlugin} from "./react-shared-runtime-plugin.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const output=resolve(root,"frontend/apps/ProjectLeads/generated");
await build({configFile:false,plugins:[sharedReactRuntimePlugin({runtimeImportPath:"../../../vendor/react-runtime.js"})],root,base:"./",logLevel:"warn",
 define:{"process.env.NODE_ENV":JSON.stringify("production")},
 build:{lib:{entry:resolve(root,"frontend/apps/ProjectLeads/host.js"),formats:["es"],fileName:"project-leads-react-host"},
  outDir:output,emptyOutDir:true,minify:"oxc",sourcemap:false,target:"es2022",
  rolldownOptions:{output:{codeSplitting:false}}}});
const bundle=readFileSync(resolve(output,"project-leads-react-host.js"),"utf8");
assert.match(bundle,/createProjectLeadsHost/);
assert.match(bundle,/data-pl-react-root/);
// The shared PDF engine is a separately published asset, loaded only for document output.
assert.ok(Buffer.byteLength(bundle)<800000,"Project Leads host unexpectedly includes the shared PDF engine");
assert.match(bundle,/project_leads_set_/);
assert.doesNotMatch(bundle,/\bprocess\s*\.\s*env\b/);
assert.doesNotMatch(bundle,/\b(?:from|import)\s*["'](?:react|react-dom|scheduler)(?:\/[^"']*)?["']/);
console.log(JSON.stringify({bundle:"project-leads-react-host.js",bytes:Buffer.byteLength(bundle)}));
