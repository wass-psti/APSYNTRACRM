/** CP-TT-AVATARS-01: employees' profile pictures for application surfaces.
 * The shell loads the signed co-member avatar paths once per workspace and
 * registers them here; renderers ask for avatar content by user id. Without a
 * known path the content is plain initials, so no image is requested and the
 * signed-in user's own photo is never shown in someone else's circle. */
import {avatarImageMarkup} from './profile-avatar.js';
import {verifiedBoardAvatarPath} from './board/collaboration/people.js';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const EMPTY=Object.freeze({workspaceId:null,paths:new Map()});
let registry=EMPTY;

/** Accept "<uuid>" or the attendance owner form "cloud:<uuid>"; OJT ids have no photo. */
export function memberAvatarUserId(value){
 const raw=String(value??'').trim();
 const id=raw.startsWith('cloud:')?raw.slice(6):raw;
 return UUID.test(id)?id.toLowerCase():null;
}

/** Validate the signed read for the current workspace; fail closed to no photos. */
export function parseMemberAvatars(result,workspaceId){
 if(!result||typeof result!=='object'||result.contract!=='apsyntra-member-avatars-v1'||
    !workspaceId||result.workspaceId!==workspaceId||!Array.isArray(result.avatars)||result.avatars.length>5000)
  return null;
 const paths=new Map();
 for(const row of result.avatars){
  const id=memberAvatarUserId(row?.userId);
  const path=id&&verifiedBoardAvatarPath(row?.avatarPath,id);
  if(path)paths.set(id,path);
 }
 return Object.freeze({workspaceId,paths});
}

export function setMemberAvatars(model){registry=model?.paths instanceof Map?model:EMPTY;}
export function memberAvatarPath(userId,{workspaceId=registry.workspaceId}={}){
 const id=memberAvatarUserId(userId);
 return id&&workspaceId===registry.workspaceId?registry.paths.get(id)||null:null;
}
/** Also register the signed-in user's own path from the access context. */
export function addOwnMemberAvatar(userId,path){
 const id=memberAvatarUserId(userId);
 const safe=id&&verifiedBoardAvatarPath(path,id);
 if(!safe||registry===EMPTY)return;
 const paths=new Map(registry.paths);paths.set(id,safe);
 registry=Object.freeze({workspaceId:registry.workspaceId,paths});
}

export function memberInitials(name){
 return String(name||'').replace(/\([^)]*\)/g,' ').trim().split(/\s+/).filter(Boolean)
  .slice(0,2).map(word=>Array.from(word)[0].toUpperCase()).join('')||'?';
}

/** Inner content for an avatar circle: photo with initials fallback, or initials. */
export function memberAvatarContent(initials,userId){
 const id=memberAvatarUserId(userId);
 const path=id&&memberAvatarPath(id);
 return path?avatarImageMarkup(initials,{path,userId:id}):esc(initials);
}
