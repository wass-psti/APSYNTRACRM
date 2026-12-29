import {build} from 'vite';
import {resolve} from 'node:path';
import {sharedReactRuntimePlugin} from './react-shared-runtime-plugin.mjs';
await build({
 configFile:false,plugins:[sharedReactRuntimePlugin({runtimeImportPath:'../../../../vendor/react-runtime.js'})],logLevel:'warn',base:'./',
 define:{'process.env.NODE_ENV':JSON.stringify('production')},
 build:{lib:{entry:resolve('frontend/board/collaboration/ui/mount-rich-editor.tsx'),formats:['es'],
   fileName:'board-update-rich-host',cssFileName:'board-update-rich-host'},
  outDir:resolve('frontend/board/collaboration/ui/generated'),emptyOutDir:true,minify:'oxc',target:'es2022',
  rolldownOptions:{output:{codeSplitting:false}}}
});
