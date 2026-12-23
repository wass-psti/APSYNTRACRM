/** A share link is a navigation target, never an access grant. */
import {validUuid} from '../../data.js';
const updateId=value=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value);
export function boardUpdateLinkHash(boardId,itemId,id){
 if(!validUuid(boardId)||!validUuid(itemId)||!updateId(id))throw new Error('Invalid update link');
 return '#/boards/'+boardId+'/items?updateItem='+itemId+'&update='+id;
}
export function parseBoardUpdateLink(hash){
 if(typeof hash!=='string')return null;
 const [path,query,...extra]=hash.split('?');
 const match=/^#\/boards\/([^/]+)\/items$/.exec(path);
 if(!match||!validUuid(match[1])||extra.length)return null;
 const fields=new URLSearchParams(query);
 const itemId=fields.get('updateItem'),id=fields.get('update');
 if(!validUuid(itemId)||!updateId(id)||fields.getAll('updateItem').length!==1||fields.getAll('update').length!==1)return null;
 return {boardId:match[1],itemId,updateId:id};
}
