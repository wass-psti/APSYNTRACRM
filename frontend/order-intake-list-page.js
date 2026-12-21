import {filterOrderIntakeRows} from './order-intake-read-state.js';

export const ORDER_INTAKE_LIST_LIMIT = 50;
const pageOrder = 'date_received.desc.nullslast,id.desc,record_kind.asc';
const facetFields = [
  'id','workspace_id','record_kind','revision','source_key','archived',
  'fiscal_year','company','industry','currency','account_manager',
  'client_name','historical_client_name','buyer_in_charge','end_user_in_charge',
];
const supported = new Set(['year','company','industry','currency','manager','status','kind','sort']);
const unavailable = () => Object.assign(Error('The signed registry did not return a complete page count.'),{code:'OI_PAGE_UNAVAILABLE'});

export function canPageOrderIntake(route) {
  if (route?.section !== 'all-orders') return false;
  const f = route.filters ?? {};
  return Object.entries(f).every(([key,value])=>!value||supported.has(key)) &&
    (!f.sort||f.sort==='received-desc') &&
    (!f.year||String(Number(f.year))===f.year) && f.currency!=='Unknown currency';
}

const inValues = values => 'in.('+[...new Set(values)].map(value=>JSON.stringify(value)).join(',')+')';

function params(client, filters, offset, limit) {
  const query = new URLSearchParams({
    workspace_id:'eq.'+client.workspaceId, order:pageOrder, offset:String(offset),
    limit:String(limit), or:'(archived.eq.false,archived.is.null)',
  });
  for (const [key,column] of [
    ['company','company'],['industry','industry'],['currency','currency'],
    ['manager','account_manager'],['kind','record_kind'],
  ]) if(filters[key])query.set(column,inValues([filters[key]]));
  if(filters.year)query.set('fiscal_year','eq.'+filters.year);
  if(filters.status)query.set('status',inValues([filters.status,...filters.status.split(',')]));
  return query;
}

function parseCount(range, offset, rows) {
  const match=/^(?:(\d+)-(\d+)|\*)\/(\d+)$/.exec(range??'');
  if(!match)throw unavailable();
  const total=Number(match[3]);
  if(!Number.isSafeInteger(total)||total<0)throw unavailable();
  if(rows===0){
    if(match[1]!==undefined||total>offset)throw unavailable();
  }else if(Number(match[1])!==offset||Number(match[2])!==offset+rows-1||total<offset+rows){
    throw unavailable();
  }
  return total;
}

function validateMatching(client, rows, filters, limit) {
  if(!Array.isArray(rows)||rows.length>limit||
     rows.some(row=>row.archived===true)||new Set(rows.map(row=>row.id)).size!==rows.length||
     filterOrderIntakeRows(rows,filters).length!==rows.length)throw unavailable();
  rows.forEach(row=>client.validateReadRow(row));
  return rows;
}

export async function readOrderIntakeListPage(client, route, page=0) {
  if(!canPageOrderIntake(route)||!Number.isSafeInteger(page)||page<0||
     page>Math.floor(Number.MAX_SAFE_INTEGER/ORDER_INTAKE_LIST_LIMIT))throw unavailable();
  const filters=route.filters??{};
  async function get(next) {
    const offset=next*ORDER_INTAKE_LIST_LIMIT;
    const query=params(client,filters,offset,ORDER_INTAKE_LIST_LIMIT);
    const result=await client.request(()=>client.auth.authorized(
      '/rest/v1/order_intake_operational_registry?'+query,{retryableRead:true,exactCount:true}));
    const rows=validateMatching(client,result?.data,filters,ORDER_INTAKE_LIST_LIMIT);
    const total=parseCount(result.contentRange,offset,rows.length);
    if(rows.length!==Math.min(ORDER_INTAKE_LIST_LIMIT,Math.max(0,total-offset)))throw unavailable();
    return {rows,total,page:next,pages:Math.max(1,Math.ceil(total/ORDER_INTAKE_LIST_LIMIT))};
  }
  let result;
  try{result=await get(page);}
  catch(error){
    // A deletion can make an old page invalid. Read the count from page one,
    // then reopen the new last page without inventing a count.
    if(page===0||error?.status!==416)throw error;
    result=await get(0);
  }
  const last=Math.min(page,result.pages-1);
  const resolved=result.page===last?result:await get(last);
  if(resolved.page>=resolved.pages)throw unavailable();
  return resolved;
}

async function collect(client,filters,isCurrent,fields) {
  const rows=[],ids=new Set(),limit=fields?1000:100;
  while(isCurrent()){
    const query=params(client,filters,rows.length,limit);
    if(fields)query.set('select',fields.join(','));
    const list=validateMatching(client,await client.read(query),filters,limit);
    if(!isCurrent())return null;
    if(!list.length)return rows;
    for(const row of list){
      if(ids.has(row.id))throw Error('Orders changed while paging. Refresh to reconcile.');
      ids.add(row.id);rows.push(row);
    }
  }
  return null;
}

export const readOrderIntakeListFacets=(client,isCurrent)=>
  collect(client,{},isCurrent,facetFields);

export function readAllMatchingOrderIntakeRows(client,route,isCurrent) {
  if(!canPageOrderIntake(route))throw unavailable();
  return collect(client,route.filters??{},isCurrent);
}

/** Keep a signed server page separate from the established complete reader. */
export function createOrderIntakeListState({
  clientFor, routeFor, pageFor, setPage, isCurrent, onChange, fallback,
}) {
  let state=null, facets=null, generation=0, pending=null;
  const emit=next=>{state=next;onChange();};
  const same=scope=>state?.scope===scope;
  async function load(scope,refresh=false){
    const route=routeFor(),page=pageFor();
    if(!isCurrent(scope)||!canPageOrderIntake(route))return;
    const key=JSON.stringify(route.filters??{});
    if(same(scope)&&state.fallback)return refresh?fallback.refresh(scope,true):fallback.open(scope,true);
    if(pending?.scope===scope&&pending.route===route&&pending.key===key&&pending.page===page&&!refresh)return pending.promise;
    const previous=same(scope)&&state.key===key&&state.page===page?state:null;
    if(previous&&!previous.error&&!previous.busy&&!refresh)return;
    const run=++generation;
    const current=()=>run===generation&&isCurrent(scope)&&routeFor()===route;
    const visible=same(scope)&&state.key===key?state:null;
    const start={scope,key,page,rows:visible?.rows??[],pageData:visible?.pageData??null,
      facets:facets?.scope===scope?facets.rows:null,busy:true,refreshing:false,hasMore:false,error:''};
    emit(start);
    const promise=(async()=>{
      try{
        const client=clientFor(scope);
        const [pageData,choices]=await Promise.all([
          readOrderIntakeListPage(client,route,page),
          !refresh&&facets?.scope===scope?facets.rows:readOrderIntakeListFacets(client,current),
        ]);
        if(!current()||!choices)return;
        facets={scope,rows:choices};
        setPage(pageData.page);
        emit({...start,rows:pageData.rows,pageData,page:pageData.page,facets:choices,busy:false});
      }catch(error){
        if(!current())return;
        if(error?.code==='OI_PAGE_UNAVAILABLE'){
          emit({scope,fallback:true});
          await fallback.open(scope,true);
        }else{
          const denied=[401,403].includes(error?.status);
          if(denied)facets=null;
          emit({...start,rows:denied?[]:start.rows,pageData:denied?null:start.pageData,
            facets:denied?null:start.facets,busy:false,error:error?.message||'Order retrieval failed'});
        }
      }finally{
        if(pending?.run===run)pending=null;
      }
    })();
    pending={scope,route,key,page,run,promise};
    return promise;
  }
  return {
    open:scope=>load(scope),
    refresh:scope=>load(scope,true),
    more:()=>undefined,
    read:scope=>same(scope)?state.fallback?fallback.read(scope):state:null,
    resetPage(){
      generation++;state=null;pending=null;
    },
    clear(){
      generation++;state=null;facets=null;pending=null;
    },
  };
}
