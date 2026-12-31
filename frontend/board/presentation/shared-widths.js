/** CP-BOARD-SHARING-13: one set of column widths for everyone on a board.
 * The server keeps them; any editor changes them. Each person's own saved layout
 * holds the last widths read, so a board opens at the right width at once. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
const KEY=/^(record|status|owner|due|col:[0-9a-f-]{36})$/;
const missing=error=>error?.code==='PGRST202'||error?.status===404;
export function readWidths(raw,boardId){
 if(raw?.boardId!==boardId||typeof raw.canSet!=='boolean'||!raw.widths||typeof raw.widths!=='object'||Array.isArray(raw.widths)||
  Object.entries(raw.widths).some(([key,width])=>!KEY.test(key)||!Number.isSafeInteger(width)||width<40||width>1200))
  throw new ApiError('Invalid shared column widths.',409);
 return {canSet:raw.canSet,widths:{...raw.widths}};
}
/** The widths that differ between two layouts, ready to save. */
export function changedWidths(before={},after={}){
 return Object.fromEntries(Object.entries(after).filter(([key,width])=>KEY.test(key)&&Number.isSafeInteger(width)&&before[key]!==width));
}
export class SharedBoardWidths{
 constructor(api){this.api=api;this.boards=new Map();this.saving=new Map();}
 /** Widths last confirmed for this board, or null when it has none to apply. */
 get(boardId){const known=this.boards.get(boardId);return known&&Object.keys(known.widths).length?known.widths:null;}
 known(boardId){return this.boards.has(boardId);}
 clear(){this.boards.clear();this.saving.clear();}
 async read(boardId){
  if(!validUuid(boardId))throw new ApiError('Invalid board.',400);
  const serial=this.saving.get(boardId)||0;
  let next;
  try{next=readWidths(await this.api.rpc('wm_board_widths_read_v1',{p_board_id:boardId}),boardId);}
  catch(error){if(missing(error))return null;throw error;}
  // A width saved while this was loading is newer.
  if((this.saving.get(boardId)||0)!==serial)return this.boards.get(boardId)||null;
  this.boards.set(boardId,next);return next;
 }
 async save(boardId,widths,{first=false}={}){
  if(!Object.keys(widths).length)return null;
  const serial=(this.saving.get(boardId)||0)+1,before=this.boards.get(boardId);
  this.saving.set(boardId,serial);
  if(!first)this.boards.set(boardId,{canSet:true,widths:{...before?.widths,...widths}});
  try{
   const next=readWidths(await this.api.rpc('wm_board_widths_set_v1',{p_board_id:boardId,p_widths:widths,p_first:first}),boardId);
   if(this.saving.get(boardId)===serial)this.boards.set(boardId,next);
   return next;
  }catch(error){
   if(missing(error)){this.boards.delete(boardId);return null;}
   if(this.saving.get(boardId)===serial){if(before)this.boards.set(boardId,before);else this.boards.delete(boardId);}
   throw error;
  }
 }
}
