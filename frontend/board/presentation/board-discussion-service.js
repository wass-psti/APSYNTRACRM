/** Signed board discussion UI. Nothing is published until the server returns a receipt.
 * Plain text is intentionally rendered with textContent, never stored/rendered as HTML. */
let getScope=null;
export const registerBoardDiscussionScope=provider=>{if(typeof provider==='function')getScope=provider;};
export function signedDiscussionConfigured(){return !!getScope;}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createBoardDiscussionClient(scope){
 const call=async(name,args={})=>{
  await scope.verify();scope.assertCurrent();
  const result=await scope.api.rpc(name,{p_board_id:scope.boardId,...args},{freshRead:true});
  scope.assertCurrent();return result;
 };
 const message=body=>{const v=String(body??'').trim();if(!v||v.length>12000)throw Error('Enter an update of 1–12,000 characters.');return v;};
 const id=v=>{if(!uuid.test(v))throw Error('Invalid discussion reference.');return v;};
 const receipt=async promise=>{const r=await promise;if(!uuid.test(r))throw Error('Discussion write receipt could not be verified.');return r;};
 return {
  read:async before=>{const r=await call('wm_board_discussion_read_v1',{p_before:before==null?null:id(before)});if(!r||!Array.isArray(r.posts)||typeof r.can_post!=='boolean'||r.posts.some(p=>!uuid.test(p.id)||!Array.isArray(p.replies)))throw Error('Discussion response could not be verified.');return r;},
  create:(body,parent,request)=>receipt(call('wm_board_discussion_create_v1',{p_body:message(body),p_parent_id:parent==null?null:id(parent),p_request_id:id(request)})),
  edit:(post,body,revision)=>receipt(call('wm_board_discussion_edit_v1',{p_message_id:id(post),p_body:message(body),p_expected_updated_at:revision})),
  remove:(post,revision)=>receipt(call('wm_board_discussion_delete_v1',{p_message_id:id(post),p_expected_updated_at:revision}))
 };
}
export function openSignedBoardDiscussion(doc){
 const existing=doc.querySelector('.mb-disc-dialog');if(existing)return existing;
 const scope=getScope?.();if(!scope?.current())return null;
 const win=doc.defaultView,client=createBoardDiscussionClient(scope);
 const el=(tag,cls='',value='')=>{const x=doc.createElement(tag);if(cls)x.className=cls;if(value)x.textContent=value;return x;};
 const button=(label,cls,fn)=>{const b=el('button',cls,label);b.type='button';if(fn)b.addEventListener('click',fn);return b;};
 const dialog=el('dialog','mb-disc-dialog mb-disc-persistent');dialog.setAttribute('aria-labelledby','mb-disc-title');
 for(const attr of ['data-aps-select-native','data-aps-input-native','data-aps-search-native'])dialog.setAttribute(attr,'');
 const header=el('div','mb-disc-head'),close=button('×','mb-disc-tool',()=>dialog.close());close.setAttribute('aria-label','Close discussion');
 const title=el('h2','','Board Discussion');title.id='mb-disc-title';header.append(close,title,el('div','mb-disc-board',scope.title));
 const scroll=el('div','mb-disc-scroll'),editor=el('section','mb-disc-editor is-expanded'),composer=el('textarea','mb-disc-content');composer.placeholder='Write an update…';composer.setAttribute('aria-label','Write an update');composer.maxLength=12000;
 const bottom=el('div','mb-disc-bottom'),submit=el('div','mb-disc-submit'),post=button('Update','',()=>void publish());post.disabled=true;
 submit.append(post);bottom.append(el('span','mb-disc-persist-info','Plain-text updates are saved to this board.'),submit);editor.append(composer,bottom);
 const status=el('p','mb-disc-persist-info','Loading discussion…');status.setAttribute('role','status');const toolbar=el('div','mb-disc-persist-toolbar'),refresh=button('Refresh','mb-disc-tool',()=>void load()),older=button('Load older updates','mb-disc-tool',()=>void load(cursor));older.hidden=true;toolbar.append(refresh,older);
 const feed=el('div','mb-disc-posts');scroll.append(editor,status,toolbar,feed);dialog.append(header,scroll);doc.body.append(dialog);
 let active=true,busy=false,canPost=false,cursor=null,posts=[],request=null;
 const current=()=>active&&dialog.isConnected&&scope.current();
 const valid=()=>{post.disabled=busy||!canPost||!composer.value.trim();composer.disabled=!canPost||busy;refresh.disabled=busy;older.disabled=busy;};
 const fail=err=>{if(current())status.textContent=String(err?.message||'Discussion request failed.');};
 const time=v=>{const t=new Date(v);return Number.isFinite(+t)?t.toLocaleString():'';};
 const sync=()=>{if(!current()){active=false;dialog.close();return false;}return true;};
 async function load(before=null){
  if(busy||!sync())return;busy=true;valid();status.textContent='Loading discussion…';
  try{
   const data=await client.read(before);if(!sync())return;
   canPost=data.can_post;posts=before?[...posts,...data.posts.filter(p=>!posts.some(old=>old.id===p.id))]:data.posts;
   cursor=data.next_before||null;older.hidden=!cursor;render();status.textContent=posts.length?'': 'No discussion available.';
  }catch(e){canPost=false;posts=[];feed.replaceChildren();fail(e);}finally{busy=false;if(current())valid();}
 }
 async function mutate(operation,field,done){
  if(busy||!canPost||!sync())return;busy=true;valid();status.textContent='Saving…';
  let saved=false;
  try{await operation();if(!sync())return;saved=true;done?.();status.textContent='Saved.';}
  catch(e){fail(e);}finally{busy=false;if(current())valid();}
  if(saved)await load();
 }
 async function publish(){
  if(!composer.value.trim())return;
  const body=composer.value;request??=win.crypto.randomUUID();
  await mutate(()=>client.create(body,null,request),composer,()=>{composer.value='';request=null;});
 }
 composer.addEventListener('input',()=>{request=null;valid();});
 const renderMessage=(record,reply=false)=>{
  const card=el(reply?'div':'article',reply?'mb-disc-post-reply':'mb-disc-post'),head=el('div','mb-disc-post-head'),who=el('div','mb-disc-post-who');
  who.append(el('strong','',record.author_name||'Member'),el('span','mb-disc-post-time',time(record.created_at)));head.append(who);
  const actions=el('div','mb-disc-post-actions');
  if(canPost&&record.author_id===scope.actorId){
   actions.append(button('Edit','mb-disc-tool',()=>{
    const input=el('textarea','mb-disc-content');input.maxLength=12000;input.value=record.body;const save=button('Save','mb-disc-tool',()=>void mutate(()=>client.edit(record.id,input.value,record.updated_at),input));const cancel=button('Cancel','mb-disc-tool',()=>render());body.replaceWith(input);actions.replaceChildren(save,cancel);input.focus();
   }),button('Delete','mb-disc-tool',()=>{if(win.confirm(reply?'Delete this reply?':'Delete this update and its replies?'))void mutate(()=>client.remove(record.id,record.updated_at));}));
  }
  head.append(actions);const body=el('div','mb-disc-post-body mb-disc-content',record.body);card.append(head,body);
  return card;
 };
 function render(){
  feed.replaceChildren();for(const p of posts){
   const card=renderMessage(p);for(const r of p.replies)card.append(renderMessage(r,true));
   if(canPost){
    const area=el('div','mb-disc-reply-area'),input=el('textarea','mb-disc-reply-input');input.placeholder='Write a reply…';input.setAttribute('aria-label','Write a reply');input.maxLength=12000;
    let rid=null;const send=button('Reply','mb-disc-reply-send',()=>{if(!input.value.trim())return;rid??=win.crypto.randomUUID();void mutate(()=>client.create(input.value,p.id,rid),input,()=>{input.value='';rid=null;});});input.addEventListener('input',()=>rid=null);area.append(input,send);card.append(area);
   }
   feed.append(card);
  }
 }
 const timer=win.setInterval(()=>{if(!current()){active=false;dialog.close();}},500);
 dialog.addEventListener('close',()=>{active=false;win.clearInterval(timer);dialog.remove();},{once:true});
 dialog.showModal();void load();return dialog;
}
