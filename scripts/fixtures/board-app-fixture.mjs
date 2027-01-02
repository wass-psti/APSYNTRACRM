/** The real CRM entry on one ordinary Board, against isolated signed-contract replies.
 * No live credentials, network or production writes. `setup(app)` edits the fixture
 * before the page loads; `rpcReply({rpc,args,app})` answers calls this file does not. */
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {chromium} from 'playwright';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../../frontend/workspace-identity.js';
const origin='http://localhost',root=process.cwd(),id=n=>'12345678-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),mate=id(5),boardId=id(2),email='board-fixture@example.invalid';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
export const launchFixtureBrowser=()=>chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
export async function openBoardApp(browser,{width=1440,height=820,theme='light',setup=null,rpcReply=null,fallback={},hash='/boards/'+boardId+'/items'}={}){
 let clock=Date.parse('2026-12-29T10:00:00Z');const stamp=()=>new Date(clock+=1000).toISOString();
 const labels=[['done','Done','#00c875'],['in_progress','Working on it','#fdab3d'],['mb107_default','Default Label','#c4c4c4']].map(([key,name,color],position)=>({id:key,name,color,position,active:true,description:''}));
 const board={id:boardId,workspace_id:workspaceId,name:'Fixture board',description:'',status:'active',archived_at:null,trashed_at:null,created_by:actor,created_at:stamp(),updated_at:stamp(),item_count:5,member_role:'owner',board_type:'private'};
 const groups=[{id:id(3),board_id:boardId,title:'Group Title',position:0,accent_color:'#579bfc',updated_at:stamp()},{id:id(4),board_id:boardId,title:'Second group',position:1,accent_color:'#a25ddc',updated_at:stamp()}];
 let columns=[['Status','status',{labels,default_label_id:'mb107_default'}],['Date','date',{}],['Budget','number',{}]].map(([name,data_type,config],i)=>({id:id(10+i),board_id:boardId,name,data_type,column_key:'custom:fixture-'+i,position:i,system_key:null,visible:true,required:false,config,updated_at:stamp()}));
 const items=Array.from({length:5},(_,i)=>({id:id(100+i),board_id:boardId,group_id:groups[i<3?0:1].id,title:'Item '+(i+1),position:i<3?i:i-3,archived_at:null,created_by:actor,created_at:stamp(),updated_at:stamp(),status:'not_started'}));
 const values=[{item_id:items[0].id,column_id:id(10),value:'in_progress'},{item_id:items[1].id,column_id:id(10),value:'done'},{item_id:items[3].id,column_id:id(12),value:'40'}];
 const members=[{user_id:actor,role:'owner',display_name:'Fixture Owner',email},{user_id:mate,role:'editor',display_name:'Ann Cruz',email:'ann@example.invalid'}];
 const task=(text,checked)=>({type:'taskItem',attrs:{checked},content:[{type:'paragraph',content:[{type:'text',text}]}]});
 const updates={[items[1].id]:[{id:'7',body:'@Ann Cruz ready\nFirst\nSecond',authorId:mate,createdAt:stamp(),richContent:{version:1,document:{type:'doc',content:[{type:'paragraph',content:[{type:'mention',attrs:{id:mate,label:'Ann Cruz'}},{type:'text',text:' ready'}]},{type:'taskList',content:[task('First',true),task('Second',false)]}]}}}]};
 const social={replyCount:0,reactions:{},myReaction:null,seenCount:0,seenByMe:false};
 const context=await browser.newContext({viewport:{width,height:820},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'});
 await context.addInitScript(({actor,email,theme})=>{
  localStorage.setItem('apsyntra.crm.auth.v1',JSON.stringify({access_token:'disposable-signed-access',refresh_token:'disposable-signed-refresh',expires_at:Math.floor(Date.now()/1e3)+3600,user:{id:actor,email}}));
  localStorage.setItem('apsyntra.monday-ui-theme',theme);
 },{actor,email,theme});
 const calls=[],errors=[];
 const api={context,id,actor,mate,boardId,workspaceId,board,groups,items,values,updates,members,stamp,task,calls,errors,get columns(){return columns;},set columns(next){columns=next;}};
 await setup?.(api);
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin===origin){
   const path=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!path.startsWith(root+sep))return route.abort();
   try{return await route.fulfill({status:200,contentType:mime[extname(path)]||'application/octet-stream',body:await readFile(path)});}
   catch{return route.fulfill({status:404,body:'missing'});}
  }
  // The app loads Floating UI from unpkg, as in production; serve the same pinned files.
  const floating=u.hostname==='unpkg.com'&&u.pathname.match(/floating-ui\.(core|dom)\.umd\.min\.js$/);
  if(floating)return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(resolve(root,'node_modules/@floating-ui/'+floating[1]+'/dist/'+floating[0]))});
  if(!u.hostname.endsWith('.supabase.co'))return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,x-client-info'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const rpc=u.pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)?.[1];let args={};try{args=req.postDataJSON()||{}}catch{}
  if(rpc)calls.push([rpc,args]);
  const reply=(value,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(value)});
  if(u.pathname==='/auth/v1/user')return reply({id:actor,email});
  const live=items.filter(item=>!item.archived_at).sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id)),list=updates[args.p_item_id]||[];
  const decorate=row=>({attachments:[],mentions:[],updatedAt:row.createdAt,...row,boardId,itemId:args.p_item_id,social,management:{pinned:false,bookmarked:false,canEdit:row.authorId===actor,canDelete:true,canPin:true}});
  const custom=await rpcReply?.({rpc,args,url:u,request:req,method:req.method(),app:api,updates:list,decorate});
  if(custom?.bytes)return route.fulfill({status:200,headers,contentType:'application/octet-stream',body:custom.bytes});
  if(custom!==undefined)return reply(custom?.body??custom,custom?.status??200);
  const mapped={
   wm_auth_access_context:{user_id:actor,workspace_id:workspaceId,profile:{id:actor,status:'active',platform_role:'member',email,display_name:'Fixture Owner',avatar_path:null,updated_at:'2026-12-29T10:00:00Z'}},
   wm_list_boards:args.p_status==='active'?[board]:[],
   wm_get_board_shell:{board,groups,columns,members},
   wm_get_board_items_page:{items:live,values,has_more:false,next_cursor:null,counts:{total_count:live.length,active_count:live.length,archived_count:0,groups:groups.map(g=>{const n=live.filter(i=>i.group_id===g.id).length;return {group_id:g.id,total_count:n,active_count:n,archived_count:0};})}},
   work_board_access:true,
   wm_board_ui_read:{board_id:boardId,revision:1,primary_label:'Item',column_labels:{},tabs:[{key:'items',label:'Board items',visible:true,schema_mode:'item_only_v1',column_order:columns.map(c=>c.id)}]},
   wm_board_group_view_read:{board_id:boardId,groups:groups.map(g=>({group_id:g.id,collapsed:false,revision:1}))},
   wm_board_item_update_counts_v1:{boardId,counts:(args.p_item_ids||[]).map(itemId=>{const rows=updates[itemId]||[];let done=0,total=0;const walk=n=>{if(n?.type==='taskItem'){total++;if(n.attrs.checked)done++;}n?.content?.forEach(walk);};rows.forEach(r=>walk(r.richContent?.document));return {itemId,count:String(rows.length),latestCreatedAt:rows[0]?.createdAt??null,checklist:{done,total}};})},
   wm_board_item_updates_page_v6:{boardId,itemId:args.p_item_id,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,mentionsEnabled:true,managementEnabled:true,itemSubscription:true,savedOnly:!!args.p_saved_only,canPost:true,hasMore:false,totalCount:String(list.length),updates:list.map(decorate),pinnedUpdate:null},
   wm_board_mention_directory_v2:{boardId,itemId:args.p_item_id,canEdit:true,itemMembers:[actor],people:[{id:mate,label:'Ann Cruz',title:'Accountant',avatarPath:null,self:false},{id:actor,label:'Fixture Owner',title:'',avatarPath:null,self:true}]},
   wm_board_update_seen_batch_v2:{boardId,itemId:args.p_item_id,updates:(args.p_update_ids||[]).map(updateId=>({id:updateId,social:{...social,seenCount:1,seenByMe:true}}))}
  };
  return reply(mapped[rpc]??fallback[rpc]??false);
 });
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/#'+hash,{waitUntil:'domcontentloaded'});
 return Object.assign(api,{page,context,close:()=>context.close()});
}
