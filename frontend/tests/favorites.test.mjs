/** CP-CRM-FAVORITES-01: stars for apps and boards, one set per account. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFavorites,favoriteRef} from '../favorites.js';

const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const BOARD='30000000-0000-4000-8000-000000000001';
const memory=()=>{const map=new Map();return {map,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value))};};
/** A small copy of the two RPCs: pins belong to one account in one workspace. */
function server({installed=true}={}){
 const pins=new Map(),calls=[];
 const box={installed,pins,calls,fail:false,rpcFor:userId=>async(name,args)=>{
  calls.push({name,...args});
  if(!box.installed)throw Object.assign(Error('Could not find the function'),{code:'PGRST202'});
  if(box.fail)throw Error('Network');
  const key=userId+args.p_workspace_id,list=pins.get(key)||[];
  if(name==='apsyntra_favorite_set')pins.set(key,args.p_pinned?[...list.filter(ref=>ref!==args.p_ref),args.p_ref]:list.filter(ref=>ref!==args.p_ref));
  return {contract:'apsyntra-favorites-v1',userId,workspaceId:args.p_workspace_id,items:pins.get(key)||[]};
 }};
 return box;
}
const device=(api,userId,{storage=memory(),workspaceId='w1',errors=[],now}={})=>{
 const store=createFavorites({storage,now});
 store.configure({scope:()=>({userId,workspaceId}),rpc:api.rpcFor(userId),onError:error=>errors.push(error.message)});
 return store;
};

test('an app page or a board page maps to the app or board itself',()=>{
 assert.equal(favoriteRef('#/fueltrack?tab=requests'),'app:#/fueltrack');
 assert.equal(favoriteRef('#/boards/'+BOARD+'/items'),'board:'+BOARD);
 for(const bad of ['','javascript:alert(1)','https://example.com','#/<b>'])assert.equal(favoriteRef(bad),'',bad);
});

test('each account has its own pins, and a shared login shares them across devices',async()=>{
 const api=server(),ojtPhone=device(api,'ojt'),ojtLaptop=device(api,'ojt'),owner=device(api,'owner');
 await ojtPhone.toggle('#/time-tracker');
 await ojtPhone.toggle('#/boards/'+BOARD);
 await Promise.all([ojtLaptop.refresh(),owner.refresh()]);
 assert.deepEqual(ojtLaptop.list(),['app:#/time-tracker','board:'+BOARD]);
 assert.deepEqual(owner.list(),[]);
 await ojtLaptop.toggle('#/time-tracker');
 await ojtPhone.refresh({force:true});
 assert.equal(ojtPhone.has('#/time-tracker'),false,'an empty star everywhere after it is removed');
});

test('switching account or workspace on one device never shows the other pins',async()=>{
 const api=server(),storage=memory();
 await device(api,'a',{storage}).toggle('#/fueltrack');
 assert.deepEqual(device(api,'b',{storage}).list(),[]);
 assert.deepEqual(device(api,'a',{storage,workspaceId:'w2'}).list(),[]);
 assert.deepEqual(device(api,'a',{storage}).list(),['app:#/fueltrack'],'the home page can draw at once from this device');
});

test('the star goes back when the account could not be updated',async()=>{
 const api=server(),errors=[],store=device(api,'a',{errors});api.fail=true;
 const saving=store.toggle('#/tradelink');
 assert.equal(store.has('#/tradelink'),true,'fills immediately');
 assert.equal(await saving,false);
 assert.equal(store.has('#/tradelink'),false);
 assert.equal(errors.length,1);
});

test('before the migration pins stay on the device, then are saved to the account',async()=>{
 const api=server({installed:false}),errors=[],storage=memory(),store=device(api,'a',{errors,storage});
 assert.equal(await store.toggle('#/tradelink'),true);
 assert.deepEqual(errors,[]);
 api.installed=true;
 const later=device(api,'a',{storage});
 await later.refresh();
 assert.deepEqual(api.pins.get('aw1'),['app:#/tradelink']);
 assert.deepEqual(later.list(),['app:#/tradelink']);
});

test('a star pressed while the list is loading is not undone by the older answer',async()=>{
 const api=server(),store=device(api,'a');
 const reading=store.refresh(),saving=store.toggle('#/fueltrack');
 await Promise.all([reading,saving]);
 assert.equal(store.has('#/fueltrack'),true);
});

test('recently visited lists real visits, newest first, without home and settings',()=>{
 let at=1e12;const store=device(server(),'a',{now:()=>at});
 for(const href of ['#/fueltrack','#/overview','#/boards','#/settings','#/boards/'+BOARD,'#/fueltrack']){at+=61000;store.visit(href);}
 assert.deepEqual(store.recent().map(row=>row.ref),['app:#/fueltrack','board:'+BOARD]);
});

test('the database keeps pins per signed-in account and closes every other path',()=>{
 const sql=read('supabase/migrations/20270102160000_cp_crm_favorites_01.sql');
 assert.match(sql,/primary key\s*\(workspace_id,\s*user_id,\s*ref\)/i);
 assert.match(sql,/private\.ws01_signed_actor_session\(\)/);
 assert.match(sql,/private\.apsyntra_app_order_member/);
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/revoke all/i);
 assert.match(read('frontend/data.js'),/'apsyntra_favorites_read'/);
 assert.match(read('frontend/data.js'),/'apsyntra_favorite_set'/);
});

test('every star names its item and says whether it is pinned',()=>{
 const app=read('frontend/app.js'),button=app.slice(app.indexOf('function favoriteButton('),app.indexOf('function favoriteDestinations('));
 assert.match(button,/aria-pressed="/);assert.match(button,/from favorites/);assert.match(button,/data-favorite-href="'\+e\(href\)/);
 const css=read('frontend/favorites.css');
 assert.match(css,/\.aps-star\[aria-pressed="true"\] svg \{ fill: currentColor; \}/,'filled only when pinned');
});
