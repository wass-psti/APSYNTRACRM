import {parseImportFile} from './import-parse.js?v=cp-board-import-parity-01b';
import {spreadsheetHeaderChoices,selectSpreadsheetHeader,suggestSpreadsheetTypes,
 reviewSpreadsheetBoard,createSpreadsheetBoard} from './spreadsheet-board.js?v=cp-board-import-parity-01b';

export async function openSpreadsheetBoardWizard({api,auth,workspaceId,workspaceLabel,folderId=null,folderLabel='',onComplete}){
 const signed=await auth.getVerifiedUser(),context=await api.context();
 if(signed?.id!==auth.userId||context.user_id!==signed?.id||context.workspace_id!==workspaceId||
   context.profile?.status!=='active')throw Error('Signed workspace changed. Open New Board again.');
 const styleId='aps-spreadsheet-board-style';
 if(!document.getElementById(styleId)){
  const style=document.createElement('link');style.id=styleId;style.rel='stylesheet';
  style.href=new URL('./import-parity.css?v=cp-board-import-parity-01b',import.meta.url).href;
  document.head.append(style);
 }
 const {mountSpreadsheetBoardReact}=await import('../inline/ui/generated/board-inline-react-host.js?v=cp-board-import-parity-01b-cp-ws-teams-14-cp-board-file-viewer-15');
 const overlay=document.createElement('div');overlay.className='aps-import-overlay';
 document.body.append(overlay);
 let dispose;
 const close=()=>{dispose?.();overlay.remove();};
 try{
  dispose=mountSpreadsheetBoardReact(overlay,{
   workspaceId,workspaceLabel,folderLabel,
   parse:file=>parseImportFile(file,{rawRows:true,includeRowNumbers:true}),
   headers:spreadsheetHeaderChoices,selectHeader:selectSpreadsheetHeader,suggest:suggestSpreadsheetTypes,
   review:data=>reviewSpreadsheetBoard({...data,extendedReferences:api.extendedRefsSupported===true}),
   commit:(review,onProgress)=>createSpreadsheetBoard({api,auth,review,folderId,onProgress}),
   onClose:close,onComplete:async result=>{close();await onComplete(result);}
  });
 }catch(error){overlay.remove();throw error;}
}
