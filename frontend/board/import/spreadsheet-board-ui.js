import {verifyImportPeopleDirectory} from './import-native-identities.js?v=cp-board-import-parity-01d2';
import {executeHierarchyImport} from './monday-hierarchy-execution.js?v=cp-board-import-parity-01d4-hierarchy';
import {parseImportFile} from './import-parse.js?v=cp-board-import-parity-01b-cp-board-import-xls-01';
import {spreadsheetHeaderChoices,selectSpreadsheetHeader,suggestSpreadsheetTypes,
 reviewSpreadsheetBoard,createSpreadsheetBoard} from './spreadsheet-board.js?v=cp-board-import-parity-01b-cp-board-import-parity-01d2-cp-board-import-parity-01d4-hierarchy-cp-board-import-padded-identifiers-01-cp-board-import-native-formula-01-cp-board-import-native-doc-01';

let wizardActive=false;

export async function openSpreadsheetBoardWizard({api,auth,workspaceId,workspaceLabel,folderId=null,folderLabel='',onComplete,stagedFormulaReview=false,formulaCreationEnabled=false,stagedDocReview=false,docCreationEnabled=false}){
 // Protect the entire entry path, including its asynchronous signed context check.
 if(wizardActive)return;
 wizardActive=true;
 let overlay,dispose;
 try{
 const signed=await auth.getVerifiedUser(),context=await api.context();
 if(signed?.id!==auth.userId||context.user_id!==signed?.id||context.workspace_id!==workspaceId||
   context.profile?.status!=='active')throw Error('Signed workspace changed. Open New Board again.');
 const styleId='aps-spreadsheet-board-style';
 if(!document.getElementById(styleId)){
  const style=document.createElement('link');style.id=styleId;style.rel='stylesheet';
  style.href=new URL('./import-parity.css?v=cp-board-import-parity-01d4-hierarchy',import.meta.url).href;
  document.head.append(style);
 }
 const {mountSpreadsheetBoardReact,reviewAuthorSuppliedDoc}=await import('../inline/ui/generated/board-inline-react-host.js?v=cp-board-import-parity-01b-cp-ws-teams-14-cp-board-file-viewer-15-cp-board-import-parity-01c-cp-board-import-parity-01d2-cp-board-column-types-16-cp-board-import-parity-01d4-hierarchy-cp-board-import-hierarchy-default-01-cp-board-update-feed-menu-17-cp-board-import-hierarchy-visibility-01-cp-board-import-xls-01-cp-board-import-padded-identifiers-01-cp-board-import-native-formula-01-cp-board-import-native-doc-01');
 overlay=document.createElement('div');overlay.className='aps-import-overlay';
 document.body.append(overlay);
 const close=()=>{try{dispose?.();}finally{overlay.remove();wizardActive=false;}};
  dispose=mountSpreadsheetBoardReact(overlay,{
   workspaceId,workspaceLabel,folderLabel,stagedFormulaReview,formulaCreationEnabled,stagedDocReview,docCreationEnabled,
   hierarchyActorId:signed.id,hierarchyExtendedReferences:api.extendedRefsSupported===true,
   commitHierarchy:(plan,onProgress,signal)=>executeHierarchyImport({api,auth,plan,folderId,onProgress,signal,enabled:true}),
   parse:file=>parseImportFile(file,{rawRows:true,includeRowNumbers:true}),
   headers:spreadsheetHeaderChoices,selectHeader:selectSpreadsheetHeader,suggest:suggestSpreadsheetTypes,
   loadPeople:async()=>{
    const before=await auth.getVerifiedUser(),ctx=await api.context();
    if(before?.id!==signed.id||auth.userId!==signed.id||ctx.user_id!==signed.id||
       ctx.workspace_id!==workspaceId||ctx.profile?.status!=='active')throw Error('Signed workspace changed. Reopen the wizard.');
    const raw=await api.rpc('apsyntra_teams_v2',{p_workspace_id:workspaceId},{freshRead:true});
    if(auth.userId!==signed.id)throw Error('Signed People directory could not be verified.');
    return verifyImportPeopleDirectory(raw,{actorId:signed.id,workspaceId});
   },
   review:data=>reviewSpreadsheetBoard({...data,stagedFormulaReview,stagedDocReview,docReviewer:reviewAuthorSuppliedDoc,extendedReferences:api.extendedRefsSupported===true}),
   commit:(review,onProgress)=>createSpreadsheetBoard({api,auth,review,folderId,onProgress,formulaCreationEnabled,docCreationEnabled,docReviewer:reviewAuthorSuppliedDoc}),
   onClose:close,onComplete:async result=>{close();await onComplete(result);}
  });
 }catch(error){overlay?.remove();wizardActive=false;throw error;}
}
