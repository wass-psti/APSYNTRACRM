import {readFileSync,writeFileSync,copyFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const path=fileURLToPath(new URL('../app.js',import.meta.url));
const original=readFileSync(path,'utf8');
const marker="import {renderBoardOptions} from './board/presentation/board-options.js';";
const replacement=" const boardToolbarMore = renderBoardOptions({canImport:state.edit&&canManuallyEditBoard(b,true),canRename:BOARD_CARD_LIFECYCLE_ENABLED&&state.boardManage===true&&!isProtectedBoard(b),canFavorite:!!state.context?.user_id,canTerminology:state.boardManage===true&&state.boardUi?.status==='VERIFIED_READ'&&state.tab==='items'&&BOARD_STRUCTURE_ADMIN_ENABLED,items:state.tab==='items',engineering:engineeringUi});";
if(original.includes(marker)&&original.includes(replacement)){console.log('Board options integration already installed.');process.exit(0);}
if(!original.includes("import {renderBoardTitleInfo} from './board/presentation/board-title-info.js';")||!original.includes('onSave:boardTitleInlineWriter(b,state.context)'))throw new Error('Install the board title integration first: node frontend/board/install-board-title.mjs');
const anchor="import {renderBoardTitleInfo} from './board/presentation/board-title-info.js';";
const matches=original.match(/^ const boardToolbarMore = `<details class="board-actions-menu">[^\n]+;$/gm);
if(matches?.length!==1||!matches[0].includes('data-action="board-import"')||original.split(anchor).length!==2||original.includes(marker))throw new Error('Expected board options source anchor missing or ambiguous. No changes made.');
const source=original.replace(anchor,anchor+'\n'+marker).replace(matches[0],replacement);
const backup=path+'.before-board-options.bak';if(!existsSync(backup))copyFileSync(path,backup);
writeFileSync(path,source);console.log('Board options integration installed. Backup: '+backup);
