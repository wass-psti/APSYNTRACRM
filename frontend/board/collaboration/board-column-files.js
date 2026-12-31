/** CP-BOARD-FILE-VIEWER-15: the files in the Files columns of one row, with their
 * versions, description and number of comments. The cell stays the source of the
 * current version; the database checks every change again. */
import {validUuid} from '../../data.js';
import {filesList} from '../presentation/files-column.js';
const invalid=()=>Object.assign(new Error('The file list could not be verified. Close it and open it again.'),{status:409});
const missing=error=>error?.code==='PGRST202'||/could not find the function|schema cache/i.test(String(error?.message||''));
/** The row a file was uploaded to. A duplicated row shows the same file; comments stay with the first. */
export const fileHomeItem=file=>String(file?.path||'').split('/')[1]||'';
const date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?value:null;
function file(row,boardId){
 const [entry]=filesList([{id:row?.id,path:row?.path,name:row?.name,size:row?.size,mime:row?.mime}],boardId);
 if(!entry||!Number.isSafeInteger(row.version)||row.version<1||!Number.isSafeInteger(row.comments)||row.comments<0)throw invalid();
 return {id:entry.id,path:entry.path,name:entry.name,size:entry.size,mime:entry.mime,uploadedAt:date(row.uploadedAt),uploadedBy:validUuid(row.uploadedBy)?row.uploadedBy:null,version:row.version,comments:row.comments};
}
export function normalizeColumnFiles(raw,boardId,itemId){
 if(raw?.contract!=='wm-board-column-files-v1'||raw.boardId!==boardId||raw.itemId!==itemId||typeof raw.canEdit!=='boolean'||!Array.isArray(raw.files)||!Array.isArray(raw.people))throw invalid();
 const files=raw.files.map(row=>{
  if(!validUuid(row?.columnId)||typeof row.columnName!=='string'||typeof row.description!=='string'||!Array.isArray(row.versions))throw invalid();
  return {...file(row,boardId),columnId:row.columnId,columnName:row.columnName,description:row.description,versions:row.versions.map(old=>file(old,boardId))};
 });
 const people=raw.people.filter(p=>validUuid(p?.id)&&typeof p.name==='string').map(p=>({id:p.id,name:p.name,
  avatarPath:typeof p.avatarPath==='string'&&p.avatarPath.startsWith(p.id+'/')?p.avatarPath:null}));
 return {canEdit:raw.canEdit,files,people};
}
/** What the cells already say, used until the database offers versions and comments. */
export function columnFilesFromCells(cells,boardId){
 return cells.flatMap(({column,value})=>filesList(value,boardId).map(entry=>({id:entry.id,path:entry.path,name:entry.name,size:entry.size,mime:entry.mime,
  uploadedAt:date(entry.uploaded_at),uploadedBy:validUuid(entry.uploaded_by)?entry.uploaded_by:null,version:1,comments:0,
  columnId:column.id,columnName:String(column.name||'Files'),description:'',versions:[]})));
}
/** null while the database update is not applied yet. */
export async function loadColumnFiles(api,boardId,itemId){
 let raw;try{raw=await api.rpc('wm_board_column_files_read_v1',{p_board_id:boardId,p_item_id:itemId},{freshRead:true});}
 catch(error){if(missing(error))return null;throw error;}
 return normalizeColumnFiles(raw,boardId,itemId);
}
export async function addColumnFileVersion(api,boardId,itemId,columnId,fileId,entry){
 const raw=await api.rpc('wm_board_column_file_version_add_v1',{p_board_id:boardId,p_item_id:itemId,p_column_id:columnId,p_file_id:fileId,
  p_file:{id:entry.id,path:entry.path,name:entry.name,size:entry.size,mime:entry.mime}},{retryUnauthorized:false});
 if(raw?.fileId!==entry.id||!filesList(raw.value,boardId).some(row=>row.id===entry.id))throw invalid();
 return raw.value;
}
export async function setColumnFileNote(api,boardId,fileRow,description){
 const raw=await api.rpc('wm_board_column_file_note_set_v1',{p_board_id:boardId,p_item_id:fileHomeItem(fileRow),p_file_id:fileRow.id,p_description:description},{retryUnauthorized:false});
 if(raw?.fileId!==fileRow.id||typeof raw.description!=='string')throw invalid();
 return raw.description;
}
/** Stored versions that may be deleted, once no cell of the board uses the file. */
export async function forgetColumnFile(api,boardId,itemId,fileId){
 let raw;try{raw=await api.rpc('wm_board_column_file_forget_v1',{p_board_id:boardId,p_item_id:itemId,p_file_id:fileId},{retryUnauthorized:false});}
 catch(error){if(missing(error))return null;throw error;}
 if(raw?.fileId!==fileId||typeof raw.removed!=='boolean'||!Array.isArray(raw.paths))throw invalid();
 return raw.removed?raw.paths:[];
}
