/** The Word document renderer of the file viewer, loaded only when a .docx is opened. */
import {build} from 'vite';
import {resolve} from 'node:path';
await build({
 configFile:false,logLevel:'warn',base:'./',
 define:{'process.env.NODE_ENV':JSON.stringify('production')},
 build:{lib:{entry:resolve('frontend/board/collaboration/docx/board-docx.ts'),formats:['es'],fileName:'board-docx-host'},
  outDir:resolve('frontend/board/collaboration/docx/generated'),emptyOutDir:true,minify:'oxc',target:'es2022',
  rolldownOptions:{output:{codeSplitting:false}}}
});
