/** In-memory replies for CP-BOARD-VIEWS-12: rows, table views, subitems and their updates.
 * They keep the server's rules that the interface depends on: revisions, names and order. */
export function boardViewsServer({editable=true,contract=true}={}){
 const s={views:[],order:[],hidden:[],subs:[],columns:[{key:'status',name:'Status',data_type:'status'},{key:'date',name:'Date',data_type:'date'}],trash:[],updates:{},failNext:null,main:null};
 const stale={status:400,body:{code:'40001',message:'Someone changed this. Reload the board.'}},missing={status:404,body:{code:'PGRST202',message:'Could not find the function'}};
 const reply=async({rpc,args,app})=>{
  if(!rpc)return undefined;
  if(s.failNext===rpc){s.failNext=null;return {status:400,body:{code:'22023',message:'The server refused this change.'}};}
  if(!contract&&/_views?_|view_mutate|subitems_\w+_v2|subitem_(?:counts|columns|update)/.test(rpc))return missing;
  const sorted=group=>app.items.filter(i=>i.group_id===group&&!i.archived_at).sort((a,b)=>a.position-b.position);
  if(rpc==='wm_add_board_item'){await new Promise(done=>setTimeout(done,150));const id=app.id(500+app.items.length);app.items.push({id,board_id:app.boardId,group_id:args.p_group_id,title:args.p_title,position:sorted(args.p_group_id).length,archived_at:null,created_by:app.actor,created_at:app.stamp(),updated_at:app.stamp(),status:'not_started'});app.board.updated_at=app.stamp();return {body:id};}
  if(rpc==='wm_move_board_item'){const item=app.items.find(i=>i.id===args.p_item_id),rest=sorted(args.p_group_id).filter(i=>i!==item);rest.splice(args.p_position,0,item);rest.forEach((i,n)=>{i.position=n;});return {status:200,body:null};}
  if(rpc==='wm_set_board_cell_if_current'){const v=app.values.find(v=>v.item_id===args.p_item_id&&v.column_id===args.p_column_id);if(v)v.value=args.p_value;else app.values.push({item_id:args.p_item_id,column_id:args.p_column_id,value:args.p_value});return {status:200,body:null};}
  const views=(extra={})=>({body:{board_id:app.boardId,editable,views:[...(s.main?[s.main]:[]),...s.views],order:s.order,hidden:s.hidden,...extra}});
  if(rpc==='wm_board_views_read_v2')return views();
  if(rpc==='wm_board_view_prefs_set_v2'){s.order=args.p_order;s.hidden=args.p_hidden;return {status:200,body:null};}
  if(rpc==='wm_board_view_mutate_v2'){
   const p=args.p_patch,source=s.views.find(v=>v.id===args.p_view_id),make=(name,extra)=>({id:app.id(800+app.calls.length),name,is_main:false,filters:{},sort:[],config:{},position:s.views.length,created_by:app.actor,creator_name:'Fixture Owner',creator_avatar:null,created_at:app.stamp(),updated_at:app.stamp(),...extra});
   if(['create','duplicate'].includes(args.p_action)){const base=p.name||(source?source.name+' (copy)':'Table');let name=base,n=1;while(s.views.some(v=>v.name===name))name=base+' '+(++n);const view=make(name,{filters:p.filters||source?.filters||{},sort:p.sort||source?.sort||[],config:p.config||source?.config||{}});s.views.push(view);return views({view_id:view.id});}
   if(args.p_action==='save_main'){if((s.main?.updated_at??null)!==args.p_expected_updated_at)return stale;s.main={...(s.main||make('Main table',{is_main:true})),...p,updated_at:app.stamp()};return views({view_id:s.main.id});}
   if(!source||source.updated_at!==args.p_expected_updated_at)return stale;
   if(args.p_action==='delete')s.views.splice(s.views.indexOf(source),1);else Object.assign(source,p,{updated_at:app.stamp()});
   return views({view_id:source.id});
  }
  if(['wm_board_group_cas','wm_r142_group_appearance_v1'].includes(rpc)){const group=app.groups.find(g=>g.id===args.p_group_id),color=args.p_accent_color;
   await new Promise(done=>setTimeout(done,120));if(group.updated_at!==args.p_expected_updated_at)return stale;
   Object.assign(group,{title:args.p_title,updated_at:app.stamp()},color?{accent_color:color}:{});
   return {body:{boardId:app.boardId,groupId:group.id,action:args.p_action,title:group.title,accentColor:group.accent_color,updatedAt:group.updated_at}};}
  if(rpc==='wm_board_subitem_counts_v1')return {body:{board_id:app.boardId,counts:s.subs.reduce((all,x)=>({...all,[x.parent_id]:(all[x.parent_id]||0)+1}),{})}};
  if(rpc==='wm_board_subitem_columns_mutate_v1'){let key=args.p_key;const at=s.columns.findIndex(c=>c.key===key);
   if(args.p_action==='add')s.columns.push({key:key=app.id(700+app.calls.length),name:args.p_patch.name,data_type:args.p_patch.data_type});if(args.p_action==='rename')s.columns[at].name=args.p_patch.name;
   if(args.p_action==='delete')s.trash.push({at,column:s.columns.splice(at,1)[0]});if(args.p_action==='restore'){const t=s.trash.find(t=>t.column.key===key);s.columns.splice(t.at,0,t.column);}
   return {body:{board_id:app.boardId,key,columns:s.columns}};}
  if(rpc.startsWith('wm_board_subitems_mutate')){const row=s.subs.find(x=>x.id===args.p_id),p=args.p_patch;
   if(['update','delete','archive'].includes(args.p_action)&&row?.updated_at!==args.p_expected_updated_at)return stale;
   if(args.p_action==='create')s.subs.push({id:app.id(900+app.calls.length),parent_id:args.p_parent_id,title:p.title,status:'none',owner_id:null,due_date:null,due_time:null,cells:{},created_by:app.actor,created_at:app.stamp(),updated_at:app.stamp(),archived_at:null});
   if(args.p_action==='duplicate')s.subs.push({...row,id:app.id(900+app.calls.length),title:row.title+' (copy)',updated_at:app.stamp()});
   if(args.p_action==='update'){const {cells={},...rest}=p;Object.assign(row,rest,{cells:{...row.cells,...cells},updated_at:app.stamp()});}
   if(['delete','archive'].includes(args.p_action)){s.subs.splice(s.subs.indexOf(row),1);s.trash.push({row});}
   if(args.p_action==='restore')s.subs.unshift(s.trash.find(t=>t.row?.id===args.p_id).row);app.board.updated_at=app.stamp();}
  if(rpc.startsWith('wm_board_subitems_')){const v2=rpc.endsWith('v2');return {body:{board_id:args.p_board_id,parent_id:args.p_parent_id,editable,...(v2?{columns:s.columns}:{}),items:s.subs.filter(x=>x.parent_id===args.p_parent_id).map(({cells,...x})=>v2?{...x,cells,update_count:(s.updates[x.id]||[]).length}:x)}};}
  if(rpc.startsWith('wm_board_subitem_update')){const list=s.updates[args.p_subitem_id]??=[];
   if(args.p_action==='post')list.unshift({id:app.id(950+app.calls.length),body:args.p_body,created_at:app.stamp(),edited_at:null,author_id:app.actor,author_name:'Fixture Owner',author_avatar:null,can_edit:true,can_delete:true});
   if(args.p_action==='edit')Object.assign(list.find(u=>u.id===args.p_update_id),{body:args.p_body,edited_at:app.stamp()});if(args.p_action==='delete')list.splice(list.findIndex(u=>u.id===args.p_update_id),1);
   return {body:{subitem_id:args.p_subitem_id,updates:list,can_post:editable}};}
  return undefined;
 };
 return {state:s,reply};
}
