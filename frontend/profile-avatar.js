/** Profile picture selection, crop preview and signed persistence UI. */
export const AVATAR_MAX_SOURCE_BYTES=5*1024*1024;
export const AVATAR_OUTPUT_SIZE=256;
const types=Object.freeze({
 'image/jpeg':'jpeg',
 'image/png':'png',
 'image/webp':'webp'
});
function mimeFromHeader(bytes){
 if(bytes.length>=3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'image/jpeg';
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))return 'image/png';
 if(bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'
  &&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'image/webp';
 return null;
}
export async function inspectAvatarFile(file){
 if(!(file instanceof Blob)||!types[file.type])
  throw new Error('Choose a JPEG, PNG or WebP photo.');
 if(file.size===0||file.size>AVATAR_MAX_SOURCE_BYTES)
  throw new Error('Choose an image smaller than 5 MB.');
 const bytes=new Uint8Array(await file.slice(0,16).arrayBuffer());
 if(mimeFromHeader(bytes)!==file.type)
  throw new Error('Image content does not match its file type.');
 return file.type;
}
/** Decode browser-side; crop into square WebP to remove original metadata. */
export async function prepareAvatarImage(file,{positionX=50,positionY=50,zoom=1}={}){
 await inspectAvatarFile(file);
 if(![positionX,positionY,zoom].every(Number.isFinite)
  ||positionX<0||positionX>100||positionY<0||positionY>100||zoom<1||zoom>3)
  throw new Error('Invalid photo positioning.');
 const url=URL.createObjectURL(file);
 let bitmap;
 try{
  bitmap=await new Promise((resolve,reject)=>{
   const image=new Image();
   image.onload=()=>resolve(image);
   image.onerror=()=>reject(new Error('The selected image cannot be decoded.'));
   image.src=url;
  });
  if(!bitmap.naturalWidth||!bitmap.naturalHeight
   ||bitmap.naturalWidth>8192||bitmap.naturalHeight>8192
   ||bitmap.naturalWidth*bitmap.naturalHeight>16000000)
   throw new Error('Image dimensions exceed the supported limit.');
  const canvas=document.createElement('canvas');
  canvas.width=AVATAR_OUTPUT_SIZE;canvas.height=AVATAR_OUTPUT_SIZE;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('Image cropping is not available in this browser.');
  const side=Math.min(bitmap.naturalWidth,bitmap.naturalHeight)/zoom;
  const cropX=(bitmap.naturalWidth-side)*positionX/100;
  const cropY=(bitmap.naturalHeight-side)*positionY/100;
  ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,AVATAR_OUTPUT_SIZE,AVATAR_OUTPUT_SIZE);
  ctx.drawImage(bitmap,cropX,cropY,side,side,0,0,AVATAR_OUTPUT_SIZE,AVATAR_OUTPUT_SIZE);
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(
   value=>value?.type==='image/webp'?resolve(value):reject(new Error('WebP image export is not supported.')),
   'image/webp',.86
  ));
  if(blob.size===0||blob.size>400000)
   throw new Error('The prepared profile picture exceeds the 400 KB limit.');
  return blob;
 }finally{URL.revokeObjectURL(url);}
}

function escapeHtml(value){
 return String(value??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
 }[c]));
}
let activePreviewUrl=null;
const avatarHydrationTokens=new WeakMap();
const avatarHydrationStates=new WeakMap();
let avatarHydrationCounter=0;
const deferredAvatars=new WeakMap();
const visibilityManagers=new WeakMap();

/** Observe the visible initials container, not the hidden image. A single
 * observer per document handles nested-scroll clipping; removed rows are
 * unregistered rather than retaining their detached DOM or signing later. */
function visibilityManager(doc){
 const win=doc?.defaultView;
 if(!win?.IntersectionObserver||!win?.MutationObserver||!doc.documentElement)return null;
 if(visibilityManagers.has(doc))return visibilityManagers.get(doc);
 const targets=new Map();
 let observer,removals;
 function remove(record){
  const records=targets.get(record.target);
  if(!records?.delete(record))return;
  if(deferredAvatars.get(record.img)===record)deferredAvatars.delete(record.img);
  if(!records.size){targets.delete(record.target);observer.unobserve(record.target);}
  if(!targets.size)removals.disconnect();
 }
 observer=new win.IntersectionObserver(entries=>{
  for(const entry of entries){
   for(const record of [...(targets.get(entry.target)||[])]){
    if(!record.current()){remove(record);record.discard();continue;}
    if(entry.isIntersecting){remove(record);void record.start();}
   }
  }
 });
 removals=new win.MutationObserver(changes=>{
  for(const change of changes)for(const node of change.removedNodes){
   const images=[...(node.querySelectorAll?.('img[data-avatar-current]')||[])];
   if(node.matches?.('img[data-avatar-current]'))images.push(node);
   for(const img of images){
    const record=deferredAvatars.get(img);
    if(record&&!record.current()){remove(record);record.discard();}
   }
  }
 });
 const manager={remove,add(record){
  if(!targets.size)removals.observe(doc.documentElement,{childList:true,subtree:true});
  if(!targets.has(record.target)){targets.set(record.target,new Set());observer.observe(record.target);}
  targets.get(record.target).add(record);deferredAvatars.set(record.img,record);
 }};
 visibilityManagers.set(doc,manager);
 return manager;
}
/** Compare an already-authenticated session's identity, not its rotating
 * access token. These claims are used only for equality, never authorization. */
function avatarSessionIdentity(auth){
 const token=auth?.accessToken;
 if(!token)return null;
 try{
  const encoded=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
  const claims=JSON.parse(atob(encoded));
  if(claims.sub===auth.userId&&typeof claims.session_id==='string'&&claims.session_id)
   return JSON.stringify([claims.session_id,claims.role]);
 }catch{}
 return token;
}
function cancelDeferredAvatar(img){
 const record=deferredAvatars.get(img);
 if(record){record.manager.remove(record);record.discard();}
}
function releasePreview(){
 if(activePreviewUrl){URL.revokeObjectURL(activePreviewUrl);activePreviewUrl=null;}
}
export function stopAvatarPreview(){releasePreview();}

/** Keep a newer locally confirmed avatar reference when a background context
 * request began before the avatar mutation committed. Never merge across users.
 */
export function mergeProfileAvatarContext(previous,next){
 if(!previous||!next||previous.user_id!==next.user_id)return next;
 const previousUpdated=Date.parse(previous.profile?.updated_at||'');
 const nextUpdated=Date.parse(next.profile?.updated_at||'');
 if(!Number.isFinite(previousUpdated)||!Number.isFinite(nextUpdated)||previousUpdated<=nextUpdated)
  return next;
 return {
  ...next,
  profile:{
   ...next.profile,
   avatar_path:previous.profile?.avatar_path??null,
   updated_at:previous.profile?.updated_at??next.profile?.updated_at
  }
 };
}

/** Shared avatar contents for every profile surface; callers may bind another
 * authorized user's stable object path and UUID without copying profile data. */
export function avatarImageMarkup(initials,{path,userId}={}){
 const reference=path&&userId?
  ' data-avatar-path="'+escapeHtml(path)+'" data-avatar-user-id="'+escapeHtml(userId)+'"':'';
 return '<span data-avatar-initials aria-hidden="true">'+escapeHtml(initials||'U')+'</span>'+
  '<img data-avatar-current alt="" hidden'+reference+' />';
}

/** Hydrate own/profile images immediately; sign co-member photos only when
 * they enter the visible roster. Results summarize immediate attempts; deferred
 * work never changes the returned result. Initials remain visible until loaded. */
export async function mountAvatarImages(container,client,path,userId,{loadTimeoutMs=12000}={}){
 const nodes=[...(container?.querySelectorAll?.('img[data-avatar-current]')||[])];
 const pending=[];
 const result={attempted:0,loaded:0,failed:0,stale:0};
 const actor=client?.auth?.userId;
 const sessionIdentity=avatarSessionIdentity(client?.auth);
 const scopedAuth=Boolean(actor&&sessionIdentity);
 const signedOut=client?.auth?.isSignedIn===false;
 for(const img of nodes){
  const fallback=img.parentElement?.querySelector('[data-avatar-initials]');
  const avatarPath=img.dataset?.avatarPath||path;
  const avatarUserId=img.dataset?.avatarUserId||userId;
  // Reusing a DOM node must not reuse its previous account's loaded image.
  const key=!signedOut&&avatarPath&&avatarUserId?JSON.stringify([avatarUserId,avatarPath,actor??null,sessionIdentity]):null;
  const previous=avatarHydrationStates.get(img);
  const deferred=deferredAvatars.get(img);
  if(deferred){
   if(previous?.key===key&&deferred.current())continue;
   cancelDeferredAvatar(img);
  }
  if(key&&previous?.key===key){
   if(previous.status==='loading')continue;
   if(previous.status==='loaded'&&img.complete&&img.naturalWidth>0&&img.src)continue;
   if(previous.status==='failed'&&previous.retryAfter>Date.now())continue;
  }
  const token=++avatarHydrationCounter;
  avatarHydrationTokens.set(img,token);
  if(!key||!client){
   avatarHydrationStates.delete(img);
   img.onload=null;img.onerror=null;
   if(!img.hidden)img.hidden=true;
   if(img.src)img.removeAttribute('src');
   if(fallback?.hidden)fallback.hidden=false;
   continue;
  }
  const target=img.parentElement;
  const manager=img.dataset?.avatarPath&&img.dataset?.avatarUserId&&actor&&sessionIdentity&&
   client.auth.isSignedIn&&actor.toLowerCase()!==avatarUserId.toLowerCase()&&target?
   visibilityManager(img.ownerDocument):null;
  const sameScope=()=> (!scopedAuth||(client.auth.isSignedIn!==false&&
   client.auth.userId===actor&&avatarSessionIdentity(client.auth)===sessionIdentity))&&
   (!manager||(img.dataset.avatarPath===avatarPath&&img.dataset.avatarUserId===avatarUserId&&
   img.parentElement===target&&container.contains(img)));
  avatarHydrationStates.set(img,{key,status:manager?'deferred':'loading',retryAfter:0});
  img.onload=null;img.onerror=null;
  img.hidden=true;img.removeAttribute('src');
  if(fallback)fallback.hidden=false;
  const isCurrent=()=>avatarHydrationTokens.get(img)===token&&
   img.isConnected!==false&&container?.isConnected!==false&&sameScope();
  const stats=manager?{attempted:0,loaded:0,failed:0,stale:0}:result;
  const releaseStale=()=>{
   if(avatarHydrationTokens.get(img)===token){
    avatarHydrationStates.delete(img);
    img.onload=null;img.onerror=null;img.hidden=true;img.removeAttribute('src');
    if(fallback)fallback.hidden=false;
   }
   stats.stale++;
  };
  const start=async()=>{
   if(!isCurrent()){releaseStale();return;}
   avatarHydrationStates.set(img,{key,status:'loading',retryAfter:0});
   stats.attempted++;
   try{
    const url=await client.signedUrl(avatarPath,avatarUserId);
    if(!isCurrent()){releaseStale();return;}
    await new Promise(resolve=>{
     let settled=false;
     const finish=loaded=>{
      if(settled)return;
      settled=true;
      clearTimeout(timeout);
      if(!isCurrent()){releaseStale();resolve(false);return;}
      img.onload=null;img.onerror=null;
      if(loaded){
       avatarHydrationStates.set(img,{key,status:'loaded',retryAfter:0});
       img.hidden=false;
       if(fallback)fallback.hidden=true;
       stats.loaded++;
      }else{
       avatarHydrationStates.set(img,{key,status:'failed',retryAfter:Date.now()+30000});
       img.hidden=true;
       img.removeAttribute('src');
       if(fallback)fallback.hidden=false;
       stats.failed++;
      }
      resolve(loaded);
     };
     const timeout=setTimeout(()=>finish(false),loadTimeoutMs);
     img.referrerPolicy='no-referrer';
     img.onload=()=>finish(img.naturalWidth>0);
     img.onerror=()=>finish(false);
     img.src=url;
     if(img.complete)queueMicrotask(()=>finish(img.naturalWidth>0));
    });
   }catch{
    if(!isCurrent()){releaseStale();return;}
    avatarHydrationStates.set(img,{key,status:'failed',retryAfter:Date.now()+30000});
    img.hidden=true;img.removeAttribute('src');
    if(fallback)fallback.hidden=false;
    stats.failed++;
   }
  };
  if(manager){
   manager.add({img,target,manager,current:isCurrent,discard:releaseStale,start});
  }else pending.push(start());
 }
 await Promise.all(pending);
 return result;
}
export function avatarPreviewMarkup(initials,{accountReference=false}={}){
 const fallback=escapeHtml(initials||'U');
 const markup='<section class="settings-avatar-editor" aria-labelledby="settings-avatar-heading">'+
  '<div class="settings-avatar-editor-head"><div><h4 id="settings-avatar-heading">Profile picture</h4>'+
  '<p>Choose a photo, adjust its crop, and save it to your account.</p></div></div>'+
  '<div class="settings-avatar-layout"><div class="settings-avatar-preview" aria-label="Profile picture preview">'+
  '<span data-avatar-initials aria-hidden="true">'+fallback+'</span>'+
  '<img data-avatar-current alt="" hidden />'+
  '<img data-avatar-image alt="Selected profile picture preview" hidden /></div>'+
  '<div class="settings-avatar-controls"><label for="settings-avatar-file" class="settings-avatar-file-label">Choose a photo</label>'+
  '<input id="settings-avatar-file" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="settings-avatar-guidance"/>'+
  '<small id="settings-avatar-guidance">JPEG, PNG or WebP · Up to 5 MB · Saved as a 256 × 256 WebP image.</small>'+
  '<div class="settings-avatar-crop" data-avatar-crop hidden>'+
  '<label for="settings-avatar-zoom">Zoom</label><input id="settings-avatar-zoom" type="range" min="100" max="300" value="100" step="10"/>'+
  '<label for="settings-avatar-pos-x">Horizontal position</label><input id="settings-avatar-pos-x" type="range" min="0" max="100" value="50" step="5"/>'+
  '<label for="settings-avatar-pos-y">Vertical position</label><input id="settings-avatar-pos-y" type="range" min="0" max="100" value="50" step="5"/>'+
  '</div><div class="settings-avatar-actions">'+
  '<button type="button" class="primary" data-avatar-save disabled>Save profile picture</button>'+
  '<button type="button" class="secondary" data-avatar-clear hidden>Discard preview</button>'+
  '<button type="button" class="secondary" data-avatar-remove hidden>Remove photo</button>'+
  '</div></div></div>'+
  '<p class="settings-avatar-status" data-avatar-status role="status" aria-live="polite"></p>'+
  '<p class="settings-avatar-gate">Photos are private. Only you and active members of a shared workspace can view your profile picture. Profile changes remain separate from account roles and permissions.</p>'+
  '</section>';
 if(!accountReference)return markup;
 return markup.replace('Profile picture</h4>','Profile photo</h4>')
  .replace('<p>Choose a photo, adjust its crop, and save it to your account.</p>','')
  .replace('<label for="settings-avatar-file" class="settings-avatar-file-label">Choose a photo</label><input id="settings-avatar-file" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="settings-avatar-guidance"/>',
   '<div class="account-file-picker"><label for="settings-avatar-file">Choose file</label><input id="settings-avatar-file" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="settings-avatar-guidance"/><span data-avatar-filename>No file chosen</span></div>')
  .replace('JPEG, PNG or WebP · Up to 5 MB · Saved as a 256 × 256 WebP image.','JPEG, PNG or WebP · up to 5 MB')
  .replace('Save profile picture</button>','Save photo</button>')
  .replace('Photos are private. Only you and active members of a shared workspace can view your profile picture. Profile changes remain separate from account roles and permissions.','Photos are private. Only you and active members of your workspace can see yours.');
}
export function mountAvatarPreview(container,{client,userId,currentPath,onSaved,onBusyChange}={}){
 releasePreview();
 const section=container?.querySelector('.settings-avatar-editor');
 if(!section)return;
 const input=section.querySelector('#settings-avatar-file');
 const filename=section.querySelector('[data-avatar-filename]');
 const image=section.querySelector('[data-avatar-image]');
 const currentImage=section.querySelector('[data-avatar-current]');
 const initials=section.querySelector('[data-avatar-initials]');
 const status=section.querySelector('[data-avatar-status]');
 const crop=section.querySelector('[data-avatar-crop]');
 const clear=section.querySelector('[data-avatar-clear]');
 const save=section.querySelector('[data-avatar-save]');
 const remove=section.querySelector('[data-avatar-remove]');
 const sliders=[...crop.querySelectorAll('input[type="range"]')];
 let selected=null,sequence=0,busy=false,previewReady=false;
 remove.hidden=!currentPath;
 const setBusy=value=>{
  busy=value;
  if(typeof onBusyChange==='function')onBusyChange(value);
  for(const control of [input,clear,save,remove,...sliders])if(control)control.disabled=value;
  section.setAttribute('aria-busy',value?'true':'false');
 };
 const restoreCurrent=()=>{
  image.hidden=true;image.removeAttribute('src');
  if(currentImage&&!currentImage.hidden)initials.hidden=true;
  else initials.hidden=false;
 };
 const reset=()=>{
  sequence++;selected=null;previewReady=false;releasePreview();
  input.value='';if(filename)filename.textContent='No file chosen';crop.hidden=true;clear.hidden=true;save.disabled=true;
  restoreCurrent();status.textContent='';
  for(const slider of sliders)slider.value=slider.id==='settings-avatar-zoom'?'100':'50';
 };
 const update=async()=>{
  const version=++sequence;
  if(!selected)return;
  previewReady=false;save.disabled=true;
  releasePreview();image.hidden=true;image.removeAttribute('src');
  if(currentImage&&!currentImage.hidden)initials.hidden=true;
  else initials.hidden=false;
  status.textContent='Preparing local preview…';
  try{
   const blob=await prepareAvatarImage(selected,{
    zoom:Number(sliders[0].value)/100,
    positionX:Number(sliders[1].value),
    positionY:Number(sliders[2].value)
   });
   if(version!==sequence||!section.isConnected)return;
   const url=URL.createObjectURL(blob);releasePreview();activePreviewUrl=url;
   image.src=url;image.hidden=false;currentImage.hidden=true;initials.hidden=true;
   crop.hidden=false;clear.hidden=false;save.disabled=false;previewReady=true;
   status.textContent='Preview ready. Save to apply this picture to your account.';
  }catch(error){
   if(version!==sequence||!section.isConnected)return;
   status.textContent=error?.message||'Unable to preview this picture.';
  }
 };
 input.addEventListener('change',()=>{
  selected=input.files?.[0]||null;
  if(filename)filename.textContent=selected?.name||'No file chosen';
  if(!selected){reset();return;}
  void update();
 });
 for(const slider of sliders)slider.addEventListener('change',()=>void update());
 clear.addEventListener('click',()=>{reset();input.focus();});
 save.addEventListener('click',async()=>{
  if(busy||!previewReady||!selected||!client||!userId)return;
  setBusy(true);status.textContent='Uploading and saving your profile picture…';
  try{
   const blob=await prepareAvatarImage(selected,{
    zoom:Number(sliders[0].value)/100,
    positionX:Number(sliders[1].value),
    positionY:Number(sliders[2].value)
   });
   const result=await client.save(blob,userId,currentPath||null);
   currentPath=result.path;
   if(typeof onSaved==='function')await onSaved({path:result.path,updatedAt:result.updatedAt,cleanupPending:result.cleanupPending});
   status.textContent=result.cleanupPending?
    'Profile picture saved. The previous image could not be deleted.':
    'Profile picture saved.';
   reset();
  }catch(error){
   status.textContent=error?.message||'Unable to save the profile picture.';
  }finally{setBusy(false);}
 });
 remove.addEventListener('click',async()=>{
  if(busy||!currentPath||!client||!userId)return;
  if(!globalThis.confirm?.('Remove your current profile picture?'))return;
  setBusy(true);status.textContent='Removing your profile picture…';
  try{
   const result=await client.remove(userId,currentPath);
   currentPath=null;remove.hidden=true;
   if(typeof onSaved==='function')await onSaved({path:null,updatedAt:result.updatedAt,cleanupPending:result.cleanupPending});
   reset();
   status.textContent=result.cleanupPending?
    'Profile picture removed from your account, but the old image could not be deleted.':
    'Profile picture removed.';
  }catch(error){
   status.textContent=error?.message||'Unable to remove the profile picture.';
  }finally{setBusy(false);}
 });
}
