import { build } from 'vite';
import { resolve } from 'node:path';
await build({
 configFile:false,logLevel:'warn',base:'./',
 define:{'process.env.NODE_ENV':JSON.stringify('production')},
 build:{lib:{entry:resolve('frontend/board/inline/ui/mount.tsx'),formats:['es'],fileName:'board-inline-react-host'},
  outDir:resolve('frontend/board/inline/ui/generated'),emptyOutDir:true,minify:'oxc',target:'es2022',
  rolldownOptions:{output:{codeSplitting:false}}}
});
