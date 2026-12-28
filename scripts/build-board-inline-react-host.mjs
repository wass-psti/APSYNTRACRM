import { build } from 'vite';
import { resolve } from 'node:path';
import {copyPortablePdfAssets} from './copy-portable-pdf-assets.mjs';
import {sharedReactRuntimePlugin} from './react-shared-runtime-plugin.mjs';
await build({
 configFile:false,plugins:[sharedReactRuntimePlugin({runtimeImportPath:'../../../../vendor/react-runtime.js'})],logLevel:'warn',base:'./',
 define:{'process.env.NODE_ENV':JSON.stringify('production')},
 build:{lib:{entry:resolve('frontend/board/inline/ui/mount.tsx'),formats:['es'],fileName:'board-inline-react-host'},
  outDir:resolve('frontend/board/inline/ui/generated'),emptyOutDir:true,minify:'oxc',target:'es2022',
  rolldownOptions:{output:{codeSplitting:false}}}
});

copyPortablePdfAssets(resolve('frontend/apps/Chatroom/ui/generated/pdfjs'));
