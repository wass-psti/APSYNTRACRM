import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('.cloudflare-build');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
  try {
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname==='/harness'){const html=await readFile(resolve(root,'APSYNTRACRM/index.html'),'utf8');const csp=html.match(/<meta http-equiv="Content-Security-Policy" content="[^"]+"\/>/)[0];res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><html lang="en"><head>'+csp+'<link rel="stylesheet" href="/APSYNTRACRM/frontend/apsyntra-styles.bundle.css"></head><body><div class="shell"><aside class="aps-sidebar"></aside><div id="inventory-native-host"></div></div></body></html>');return;}
    let path=resolve(root,'.'+decodeURIComponent(pathname));
    if(!path.startsWith(root+sep)){res.writeHead(404).end();return;}
    if((await stat(path)).isDirectory())path=resolve(path,'index.html');
    res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'}).end(await readFile(path));
  }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
  browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
  const page=await browser.newPage({viewport:{width:1200,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/Content Security Policy|violat/i.test(m.text()))errors.push(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/harness');
  // Fixture only: actual packaged native renderer and existing DomainApi,
  // with a deterministic signed API transport. Real SQL is tested separately.
  const results=await page.evaluate(async()=>{
    const {syncInventory}=await import('/APSYNTRACRM/frontend/inventory-host.js');
    const {DomainApi}=await import('/APSYNTRACRM/frontend/data.js');
    const {WORK_MANAGEMENT_WORKSPACE_ID:w}=await import('/APSYNTRACRM/frontend/workspace-identity.js');
    const u='20000000-0000-4000-8000-000000000001';
    const companies=[{id:'20000000-0000-4000-8000-000000000010',code:'WASS',name:'WASS'},{id:'20000000-0000-4000-8000-000000000011',code:'PSTI',name:'PSTI'}];
    const state={companies,categories:[],units:[],suppliers:[],locations:[],items:[]},calls=[];
    const envelope={workspaceId:w,actorId:u};
    const fail=(code,status)=>Object.assign(Error(code),{code,status});
    const auth={isSignedIn:true,userId:u,accessToken:'fixture-token',async authorized(path,options){
      if(!auth.isSignedIn)throw fail('42501',403);
      if(options.signal?.aborted)throw Error('aborted');
      const name=path.split('/').at(-1),a=options.body;
      calls.push({name,args:a,kind:options.requestKind,retry:options.retryUnauthorized});
      if(a.p_workspace_id!==w)throw Error('wrong workspace');
      if(name==='inventory_replenishment_policy_v1'||name==='inventory_set_replenishment_policy_v1'){
        if(!state.reports)throw fail('PGRST202',404);
        state.policies??={};state.policyReceipts??={};
        const item=state.items.find(i=>i.id===a.p_item_id&&i.company_code===a.p_company_code);
        if(!item)throw fail('PT409',409);
        let policy=state.policies[item.id]??{version:'0',reorder:null,maximum:null};
        if(name==='inventory_set_replenishment_policy_v1'){
          if(state.policyReceipts[a.p_command_id])return structuredClone(state.policyReceipts[a.p_command_id]);
          if(policy.version!==a.p_expected_policy_version||String(item.version)!==a.p_expected_item_version)throw fail('PT409',409);
          policy={version:String(Number(policy.version)+1),reorder:a.p_reorder,maximum:a.p_maximum};state.policies[item.id]=policy;
        }
        const receipt={...envelope,contract:'inventory-replenishment-policy-v1',companyCode:item.company_code,itemId:item.id,
          itemVersion:String(item.version),unitId:item.unit_id,minimum:Number(item.minimum_quantity).toFixed(3),...policy,
          valid:policy.reorder!==null&&Number(policy.reorder)>=Number(item.minimum_quantity),archived:!!item.archived_at,
          ...(a.p_command_id?{commandId:a.p_command_id}:{})};
        if(a.p_command_id)state.policyReceipts[a.p_command_id]=receipt;
        return structuredClone(receipt);
      }
      if(name==='inventory_operational_summary_v1'){
        if(!state.reports)throw fail('PGRST202',404);
        const n=state.items.filter(i=>!i.archived_at&&(!a.p_company_code||i.company_code===a.p_company_code)).length;
        return structuredClone({...envelope,contract:'inventory-operational-summary-v1',companyCode:a.p_company_code,asOf:'2026-12-06',
          months:['07','08','09','10','11','12'].map(month=>({month:'2026-'+month,received:month==='12'?3:0,issued:0,adjusted:0})),
          categories:n?[{id:state.categories[0].id,label:state.categories[0].name,count:n}]:[],frequency:{none:n,occasional:0,frequent:0},activeCount:n});
      }
      if(name==='inventory_identifier_lookup_v1'){
        const value=String(a.p_value??'').trim().toLowerCase();
        const records=state.items.filter(i=>!i.archived_at&&(!a.p_company_code||i.company_code===a.p_company_code)&&
          (i.sku.toLowerCase()===value||(i.identifiers??[]).some(x=>x.value.trim().toLowerCase()===value)));
        return structuredClone({...envelope,contract:'inventory-identifier-lookup-v1',companyCode:a.p_company_code,records:records.slice(0,10),truncated:records.length>10});
      }
      if(name==='inventory_report_v1'){
        if(!state.reports)throw fail('PGRST202',404);
        const kind=a.p_kind,company=a.p_company_code;
        const stock=state.items.filter(i=>!i.archived_at&&(!company||i.company_code===company)).map(i=>({
          key:i.id,company:i.company_code,counterparty:null,cells:[i.sku,i.name,i.company_code,'Fixture room','pcs','2.125','0.000','2.125']}));
        const movements=state.movements.filter(m=>!company||m.company_code===company).map(m=>({
          key:String(m.id).padStart(20,'0'),company:m.company_code,counterparty:null,cells:[String(m.id),'2026-12-06 08:00:00.000000',m.company_code,
            state.items.find(i=>i.id===m.item_id)?.sku??'Unknown',state.items.find(i=>i.id===m.item_id)?.name??'Unknown','Fixture room','pcs',
            m.kind,m.delta,m.before_quantity,m.after_quantity,m.reason,m.reference??'']}));
        const rows=(kind==='stock'?stock:kind==='movements'?movements:[]).sort((x,y)=>x.key.localeCompare(y.key)).filter(x=>!a.p_after||x.key>a.p_after);
        // Deliberately short pages exercise the full keyset export path.
        const records=rows.slice(0,1);
        return structuredClone({...envelope,contract:'inventory-report-v1',kind,companyCode:company,from:a.p_from,through:a.p_through,
          records,nextCursor:rows.length>1?records[0].key:null});
      }
      if(name==='inventory_item_labels_v1'){
        const records=state.items.filter(i=>a.p_item_ids.includes(i.id)).map(({id,company_code,sku,name})=>({id,company_code,sku,name}));
        return structuredClone({...envelope,contract:'inventory-item-labels-v1',records});
      }
      if(name==='inventory_purchase_metrics_v1'){
        if(!state.purchasing)throw fail('PGRST202',404);
        const orders=(state.purchases??[]).filter(o=>!a.p_company_code||o.company_code===a.p_company_code);
        const awaitingConfirmation=orders.filter(o=>o.status==='submitted').length;
        const receiving=orders.filter(o=>['confirmed','partially_received'].includes(o.status));
        return structuredClone({...envelope,contract:'inventory-purchase-metrics-v1',companyCode:a.p_company_code,
          summary:{openOrders:awaitingConfirmation+receiving.length,awaitingConfirmation,receivingOrders:receiving.length,overdueOrders:0},
          incomingItems:new Set(receiving.flatMap(o=>o.lines.filter(l=>l.received!==l.quantity).map(l=>l.item_id))).size});
      }
      if(name==='inventory_purchase_sources_v1'){
        return structuredClone({...envelope,contract:'inventory-purchase-sources-v1',supplierId:a.p_supplier_id,sourceAvailable:true,
          records:[{id:'50000000-0000-4000-8000-000000000001',title:'Fixture supplier PO',approved:true,linked:(state.purchases??[]).some(o=>o.source_linked)}],nextCursor:null});
      }
      if(name==='inventory_purchases_v1'){
        if(!state.purchasing)throw fail('PGRST202',404);
        const records=(state.purchases??[]).filter(o=>!a.p_company_code||o.company_code===a.p_company_code).sort((x,y)=>x.id.localeCompare(y.id));
        return structuredClone({...envelope,contract:'inventory-purchases-v1',records,nextCursor:null});
      }
      if(name==='inventory_purchase_context_v1'){
        const choices={rfq:{id:'53000000-0000-4000-8000-000000000002',title:'QA-RFQ-CONTEXT · selected quote QA-QUOTE-CONTEXT · revision 2',revision:'7',record_kind:null},
          client:{id:'53000000-0000-4000-8000-000000000004',title:'QA-CUSTOMER-CONTEXT · Synthetic customer',revision:null,record_kind:'native'},
          fund:{id:'53000000-0000-4000-8000-000000000005',title:'QA-FUND-CONTEXT · Synthetic funding reference',revision:null,record_kind:null}};
        return structuredClone({...envelope,contract:'inventory-purchase-context-v1',kind:a.p_kind,companyCode:a.p_company_code,orderId:a.p_order_id,sourceAvailable:true,records:[choices[a.p_kind]]});
      }
      if(name==='inventory_purchase_history_v1'){
        const records=(state.purchaseHistory??[]).filter(r=>r.order_id===a.p_id).sort((x,y)=>y.command_id.localeCompare(x.command_id));
        return structuredClone({...envelope,contract:'inventory-purchase-history-v1',orderId:a.p_id,records,nextCursor:null});
      }
      if(name==='inventory_purchase_command_v1'){
        state.purchases??=[];state.purchaseHistory??=[];state.purchaseReceipts??={};
        if(state.purchaseReceipts[a.p_command_id])return structuredClone(state.purchaseReceipts[a.p_command_id]);
        let row=state.purchases.find(o=>o.id===a.p_id),record;
        const draft=()=>{const {supplier_po_id,context,lines,...header}=a.p_record;return {...header,id:a.p_id,workspace_id:w,
          supplier_name:state.suppliers.find(s=>s.id===header.supplier_id).name,source_linked:row?.source_linked??!!supplier_po_id,
          rfq_linked:row?.rfq_linked??!!context?.rfq_id,client_linked:row?.client_linked??!!context?.client_po_id,fund_linked:row?.fund_linked??!!context?.fund_request_id,close_reason:null,
          status:'draft',version:row?String(Number(row.version)+1):'1',lines:lines.map((l,i)=>({...l,id:crypto.randomUUID(),workspace_id:w,order_id:a.p_id,
            company_code:header.company_code,unit_id:state.items.find(x=>x.id===l.item_id).unit_id,line_number:i+1,received:'0.000'}))};};
        if(a.p_action==='create'){record=draft();state.purchases.push(record);}
        else{
          if(!row||row.version!==a.p_expected_version)throw fail('PT409',409);
          record=structuredClone(row);record.version=String(Number(row.version)+1);
          if(a.p_action==='edit')record=draft();
          else if(a.p_action==='submit')record.status='submitted';
          else if(a.p_action==='confirm')record.status='confirmed';
          else if(a.p_action==='cancel')record.status='cancelled';
          else if(a.p_action==='close_remainder'){record.status='closed_partial';record.close_reason=a.p_record.reason;}
          else if(a.p_action==='receive'){
            const d=a.p_record;
            if(state.purchaseHistory.some(r=>r.order_id===row.id&&r.delivery_reference===d.delivery_reference))throw fail('23505',409);
            for(const l of d.lines){const line=record.lines.find(x=>x.id===l.line_id);if(!line||Number(l.quantity)>Number(line.quantity)-Number(line.received))throw fail('PT409',409);
              line.received=(Number(line.received)+Number(l.quantity)).toFixed(3);}
            for(const l of d.lines){const line=record.lines.find(x=>x.id===l.line_id);
              const before=Number(state.movements.find(m=>m.item_id===line.item_id&&m.location_id===line.location_id)?.after_quantity??0),delta=Number(l.quantity);
              state.movements.unshift({id:String(state.movements.length+1),workspace_id:w,company_code:row.company_code,item_id:line.item_id,location_id:line.location_id,
                kind:'receive',delta:delta.toFixed(3),before_quantity:before.toFixed(3),after_quantity:(before+delta).toFixed(3),reason:'Purchase receipt',reference:row.id,created_at:'2026-12-06T00:00:00Z'});
            }
            record.status=record.lines.every(x=>x.received===x.quantity)?'received':'partially_received';
            state.purchaseHistory.push({command_id:a.p_command_id,workspace_id:w,order_id:row.id,actor_id:u,delivery_reference:d.delivery_reference,received_at:'2026-12-06T00:00:00Z',lines:d.lines});
          }else throw Error('unexpected purchase action');
          state.purchases[state.purchases.indexOf(row)]=record;
        }
        const receipt={...envelope,contract:'inventory-purchase-v1',commandId:a.p_command_id,record};
        state.purchaseReceipts[a.p_command_id]=structuredClone(receipt);
        if(state.losePurchaseReceipt&&a.p_action==='receive'){state.losePurchaseReceipt=false;throw Error('fixture connection lost after receipt');}
        return structuredClone(receipt);
      }
      if(name==='inventory_metrics_v1'){
        if(!state.transactions)throw fail('PGRST202',404);
        const company=a.p_company_code,active=state.items.filter(i=>!i.archived_at&&(!company||i.company_code===company));
        const movements=(state.movements??[]).filter(m=>!company||m.company_code===company);
        const stocked=active.filter(i=>movements.some(m=>m.item_id===i.id&&Number(m.after_quantity)>0));
        return structuredClone({...envelope,contract:'inventory-metrics-v1',companyCode:company,
          summary:{activeItems:active.length,inStock:stocked.length,outOfStock:active.length-stocked.length,lowStock:0,reservedItems:0},
          openTransfers:0,openRequisitions:0,recent:movements.slice(0,10)});
      }
      if(name==='inventory_stock_overview_v1'){
        const records=state.items.filter(i=>a.p_item_ids.includes(i.id)&&(!a.p_company_code||i.company_code===a.p_company_code)).map(i=>{
          const last=(state.movements??[]).find(m=>m.item_id===i.id);
          return {item_id:i.id,company_code:i.company_code,on_hand:last?.after_quantity??'0.000',reserved:'0.000',
            available:last?.after_quantity??'0.000',outbound_in_transit:'0.000',inbound_in_transit:'0.000'};
        });
        return structuredClone({...envelope,contract:'inventory-stock-overview-v1',companyCode:a.p_company_code,records});
      }
      if(name==='inventory_stock_detail_v1'){
        const movements=(state.movements??[]).filter(m=>m.item_id===a.p_item_id&&m.company_code===a.p_company_code);
        const last=movements[0];
        const balances=last?[{workspace_id:w,company_code:last.company_code,item_id:last.item_id,location_id:last.location_id,
          on_hand:last.after_quantity,reserved:'0.000',available:last.after_quantity,version:last.balance_version??last.id}]:[];
        return structuredClone({...envelope,contract:'inventory-stock-detail-v1',companyCode:a.p_company_code,itemId:a.p_item_id,balances,movements,nextCursor:null});
      }
      if(name==='inventory_stocktake_command_v1'){
        state.stocktakes??=[];state.stocktakeReceipts??={};
        if(state.stocktakeReceipts[a.p_command_id])return structuredClone(state.stocktakeReceipts[a.p_command_id]);
        const prior=state.movements.find(m=>m.item_id===a.p_item_id&&m.location_id===a.p_location_id);
        const version=prior?.balance_version??prior?.id??'0',observed=Number(prior?.after_quantity??0),counted=Number(a.p_counted),delta=counted-observed;
        if(version!==a.p_expected_version)throw fail('PT409',409);
        let id=null;
        if(delta!==0){
          id=String(state.movements.length+1);
          state.movements.unshift({id,workspace_id:w,company_code:a.p_company_code,item_id:a.p_item_id,location_id:a.p_location_id,kind:'adjust',
            delta:delta.toFixed(3),before_quantity:observed.toFixed(3),after_quantity:counted.toFixed(3),reason:'Physical count: '+a.p_reason,
            reference:a.p_command_id,created_at:'2026-12-06T00:00:00Z'});
          // The real balance version is per location; fixture IDs are globally
          // ordered. Adapt the returned version without changing fixture IDs.
          state.movements[0].balance_version=String(Number(version)+1);
        }
        const receipt={...envelope,contract:'inventory-stocktake-v1',commandId:a.p_command_id,companyCode:a.p_company_code,
          itemId:a.p_item_id,locationId:a.p_location_id,unitId:a.p_unit_id,observed:observed.toFixed(3),counted:counted.toFixed(3),adjustment:delta.toFixed(3),
          observedVersion:version,version:delta===0?version:String(Number(version)+1),movementId:id};
        state.stocktakes.push({...receipt,reason:a.p_reason});
        state.stocktakeReceipts[a.p_command_id]=receipt;
        return structuredClone(receipt);
      }
      if(name==='inventory_post_movement_v1'){
        state.movements??=[];state.receipts??={};
        if(state.receipts[a.p_command_id])return structuredClone(state.receipts[a.p_command_id]);
        const prior=state.movements.find(m=>m.item_id===a.p_item_id&&m.location_id===a.p_location_id);
        const before=Number(prior?.after_quantity??0),delta=Number(a.p_delta),after=before+delta;
        if(after<0)throw fail('PT409',409);
        const id=String(state.movements.length+1),m={id,workspace_id:w,company_code:a.p_company_code,item_id:a.p_item_id,location_id:a.p_location_id,kind:a.p_kind,
          delta:delta.toFixed(3),before_quantity:before.toFixed(3),after_quantity:after.toFixed(3),reason:a.p_reason,reference:a.p_reference,created_at:'2026-12-06T00:00:00Z'};
        state.movements.unshift(m);
        const receipt={...envelope,contract:'inventory-movement-v1',commandId:a.p_command_id,movementId:id,companyCode:a.p_company_code,itemId:a.p_item_id,
          locationId:a.p_location_id,before:m.before_quantity,delta:m.delta,after:m.after_quantity,reserved:'0.000',version:id};
        state.receipts[a.p_command_id]=receipt;
        if(state.loseReceipt){state.loseReceipt=false;throw Error('fixture connection lost after commit');}
        return structuredClone(receipt);
      }
      if(name==='inventory_batches_v1'){
        const records=(state.batches??[]).filter(d=>d.kind===a.p_kind&&(!a.p_company_code||
          d.source_company===a.p_company_code||d.destination_company===a.p_company_code)).sort((x,y)=>x.id.localeCompare(y.id));
        return structuredClone({...envelope,contract:'inventory-batches-v1',kind:a.p_kind,records,nextCursor:null});
      }
      if(name==='inventory_batch_command_v1'){
        state.batches??=[];
        const kind=a.p_kind,action=a.p_action;
        let record=state.batches.find(x=>x.id===a.p_id);
        if(action==='create'){
          const lines=a.p_record.lines.map(l=>({...l,id:crypto.randomUUID(),workspace_id:w,version:'1',status:kind==='transfer'?'draft':'requested',
            ...(kind==='transfer'?{received:'0.000'}:{issued:'0.000',returned:'0.000'})}));
          record={id:a.p_id,workspace_id:w,kind,source_company:kind==='transfer'?lines[0].source_company:lines[0].company_code,
            destination_company:kind==='transfer'?lines[0].destination_company:null,department:kind==='requisition'?lines[0].department:null,
            purpose:kind==='requisition'?lines[0].purpose:null,status:kind==='transfer'?'draft':'requested',version:'1',lines};
          state.batches.push(record);
        }else{
          if(!record||record.version!==a.p_expected_version)throw fail('PT409',409);
          const targets=a.p_record.line_id?record.lines.filter(l=>l.id===a.p_record.line_id):record.lines;
          for(const line of targets){
            line.version=String(Number(line.version)+1);
            if(action==='submit')line.status='requested';
            else if(action==='approve')line.status='approved';
            else if(action==='dispatch')line.status='in_transit';
            else if(action==='cancel')line.status='cancelled';
            else if(action==='receive'){line.received=(Number(line.received)+Number(a.p_record.quantity)).toFixed(3);line.status=line.received===line.quantity?'received':'partially_received';}
            else if(action==='issue'){line.issued=(Number(line.issued)+Number(a.p_record.quantity)).toFixed(3);line.status=line.issued===line.quantity?'issued':'partially_issued';}
            else if(action==='return'){line.returned=(Number(line.returned)+Number(a.p_record.quantity)).toFixed(3);if(line.returned===line.quantity)line.status='returned';}
            else throw Error('unexpected batch action');
          }
          record.version=String(Number(record.version)+1);
          const all=status=>record.lines.every(l=>l.status===status);
          record.status=kind==='transfer'?(all('received')?'received':record.lines.some(l=>Number(l.received)>0)?'partially_received':
            all('in_transit')?'in_transit':all('approved')?'approved':all('requested')?'requested':all('cancelled')?'cancelled':'draft'):
            (all('returned')?'returned':record.lines.every(l=>l.issued===l.quantity)?'issued':record.lines.some(l=>Number(l.issued)>0)?'partially_issued':
             all('approved')?'approved':all('cancelled')?'cancelled':'requested');
        }
        return structuredClone({...envelope,contract:'inventory-batch-v1',commandId:a.p_command_id,record});
      }
      if(name==='inventory_documents_v1'){
        const records=(state.documents??[]).filter(d=>d.kind===a.p_kind).map(d=>d.record).filter(d=>!a.p_company_code||
          d.company_code===a.p_company_code||d.source_company===a.p_company_code||d.destination_company===a.p_company_code).sort((x,y)=>x.id.localeCompare(y.id));
        return structuredClone({...envelope,contract:'inventory-documents-v1',kind:a.p_kind,records,nextCursor:null});
      }
      if(name==='inventory_transfer_command_v1'||name==='inventory_requisition_command_v1'){
        state.documents??=[];const kind=name.includes('transfer')?'transfer':'requisition';
        const entry=state.documents.find(d=>d.kind===kind&&d.record.id===a.p_id);
        let record;
        if(a.p_action==='create'){
          record={...a.p_record,id:a.p_id,workspace_id:w,version:'1',status:kind==='transfer'?'draft':'requested',
            ...(kind==='transfer'?{received:'0.000'}:{issued:'0.000',returned:'0.000'})};state.documents.push({kind,record});
        }else{
          if(!entry||entry.record.version!==a.p_expected_version)throw fail('PT409',409);
          record={...entry.record,version:String(Number(entry.record.version)+1)};
          const action=a.p_action;
          if(action==='submit')record.status='requested';
          else if(action==='approve')record.status='approved';
          else if(action==='dispatch')record.status='in_transit';
          else if(action==='receive'){record.received=(Number(record.received)+Number(a.p_record.quantity)).toFixed(3);record.status=record.received===record.quantity?'received':'partially_received';}
          else if(action==='issue'){record.issued=(Number(record.issued)+Number(a.p_record.quantity)).toFixed(3);record.status=record.issued===record.quantity?'issued':'partially_issued';}
          else if(action==='return'){record.returned=(Number(record.returned)+Number(a.p_record.quantity)).toFixed(3);if(record.returned===record.quantity)record.status='returned';}
          else if(action==='cancel')record.status='cancelled';
          else throw Error('unexpected lifecycle action');
          entry.record=record;
        }
        return structuredClone({...envelope,contract:'inventory-'+kind+'-v1',commandId:a.p_command_id,record});
      }
      if(name==='inventory_snapshot_v1'){
        if(state.unavailable)throw fail('PGRST202',404);
        const company=a.p_company_code,items=state.items.filter(i=>(!company||i.company_code===company)&&(a.p_include_archived||!i.archived_at)&&(!a.p_after_id||i.id>a.p_after_id)).sort((x,y)=>x.id.localeCompare(y.id));
        // Model the JSON transport boundary: each receipt is independent of stored records.
        return structuredClone({...envelope,contract:'inventory-snapshot-v1',companies,categories:state.categories,units:state.units,suppliers:state.suppliers,locations:state.locations.filter(x=>!company||x.company_code===company),items:items.slice(0,a.p_limit),nextCursor:items.length>a.p_limit?items[a.p_limit-1].id:null,activeItemCount:state.items.filter(i=>!i.archived_at&&(!company||i.company_code===company)).length,transactionMetricsAvailable:false});
      }
      if(name==='inventory_save_reference_v1'){
        const list=state[{category:'categories',unit:'units',supplier:'suppliers',location:'locations'}[a.p_kind]];
        const prior=list.find(x=>x.id===a.p_id);
        if(prior&&prior.version!==a.p_expected_version)throw fail('PT409',409);
        const record={...a.p_record,id:a.p_id,workspace_id:w,version:(prior?.version??0)+1};
        if(a.p_kind==='category')record.depth=record.parent_id?2:1;
        if(prior)list.splice(list.indexOf(prior),1,record);else list.push(record);
        return structuredClone({...envelope,contract:'inventory-reference-v1',kind:a.p_kind,record});
      }
      const prior=state.items.find(i=>i.id===a.p_id);
      if(prior&&prior.version!==a.p_expected_version)throw fail('PT409',409);
      if(name==='inventory_save_item_v1'){
        if(state.items.some(i=>i.id!==a.p_id&&i.company_code===a.p_record.company_code&&i.sku.toLowerCase()===a.p_record.sku.toLowerCase()))throw fail('23505',409);
        const {barcode,qr,...recordInput}=a.p_record;
        const record={...recordInput,id:a.p_id,workspace_id:w,version:(prior?.version??0)+1,archived_at:null,identifiers:[...(barcode?[{kind:'barcode',value:barcode}]:[]),...(qr?[{kind:'qr',value:qr}]:[])]};
        if(prior)state.items.splice(state.items.indexOf(prior),1,record);else state.items.push(record);
        return structuredClone({...envelope,contract:'inventory-item-v1',record});
      }
      if(name==='inventory_archive_item_v1'&&prior){
        const record={...prior,archived_at:'2026-12-06T00:00:00Z',version:prior.version+1};
        state.items.splice(state.items.indexOf(prior),1,record);
        return structuredClone({...envelope,contract:'inventory-item-v1',record});
      }
      throw Error('unexpected RPC '+name);
    }};
    const api=new DomainApi(auth),container=document.querySelector('#inventory-native-host'),scope={container,auth,api,userId:u,workspaceId:w};
    window.inventoryHarness={syncInventory,scope,auth,state,calls};
    return {foreign:await syncInventory({...scope,workspaceId:'foreign'}),unsigned:await syncInventory({...scope,auth:{...auth,isSignedIn:false}}),mounted:await syncInventory(scope)};
  });
  assert.deepEqual(results,{foreign:false,unsigned:false,mounted:true});
  const go=name=>page.getByRole('button',{name,exact:true}).click();
  const fill=(label,value)=>page.getByLabel(label,{exact:true}).fill(value);
  const dialog=name=>page.getByRole('dialog',{name,exact:true});
  await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
  const navigationIcons=await page.locator('nav[aria-label="Inventory navigation"] button.inventory-nav').evaluateAll(buttons=>buttons.map(button=>({
    label:button.textContent.trim(),
    iconClass:button.querySelector('svg')?.getAttribute('class')??'',
    ariaHidden:button.querySelector('svg')?.getAttribute('aria-hidden')??null,
  })));
  assert.deepEqual(navigationIcons.map(item=>item.label),[
    'Dashboard','Inventory','Locations','Reference directories','Stock Movements','Transfers','Requisitions','Purchasing','Reports',
  ]);
  assert.equal(navigationIcons.length,9);
  assert.equal(new Set(navigationIcons.map(item=>item.iconClass)).size,9,'Each navigation item must use a distinct Lucide icon.');
  assert.ok(navigationIcons.every(item=>item.iconClass.includes('lucide')&&item.ariaHidden==='true'),'Navigation icons must be Lucide SVGs hidden from assistive technology because button labels provide the accessible names.');
  // Exercise the same generated sidebar links, scoped bridge and shadow CSS used by CRM.
  await page.evaluate(async()=>{
    const {sidebarPilotGroups,renderSidebarPilotGroup}=await import('/APSYNTRACRM/frontend/app-sidebar-pilot.js');
    const {parseInventoryView}=await import('/APSYNTRACRM/frontend/inventory-route.js');
    const {scope,syncInventory}=window.inventoryHarness;
    const rail=document.querySelector('.aps-sidebar');
    const select=view=>syncInventory.select({view,userId:scope.userId,workspaceId:scope.workspaceId});
    window.inventorySelect=select;
    function render(view){
      rail.innerHTML=renderSidebarPilotGroup({key:'inventory',label:'WASS/PSTI Inventory',active:true,
        escape:String,parent:'<a href="#/inventory">WASS/PSTI Inventory</a>',chevron:'',
        group:sidebarPilotGroups({inventory:{selected:view}}).inventory});
    }
    history.replaceState(null,'','#/inventory');
    render('dashboard');
    // Match the CRM shell's page-marker lifecycle in this isolated host fixture.
    const {startPageMarks}=await import('/APSYNTRACRM/frontend/page-marks.js');
    startPageMarks(document.querySelector('.shell'));
    window.addEventListener('hashchange',()=>{
      const view=parseInventoryView(location.hash);
      if(view&&select(view))render(view);
    });
  });
  const rail=page.locator('.aps-sidebar');
  const localNav=page.getByRole('navigation',{name:'Inventory navigation',includeHidden:true});
  const header=page.locator('.inventory-header h1');
  const scopedSelect=view=>page.evaluate(id=>window.inventorySelect(id),view);
  for (const width of [1440,1024,768,390]) {
    await page.setViewportSize({width,height:960});
    await localNav.waitFor({state:width>=981?'hidden':'visible'});
  }
  await page.setViewportSize({width:1440,height:960});
  for (const label of navigationIcons.map(item=>item.label)) {
    await rail.getByRole('link',{name:label,exact:true}).click();
    await header.filter({hasText:label}).waitFor();
    assert.equal((await rail.locator('a[aria-current="page"]').textContent()).trim(),label);
  }
  await page.goBack();
  await header.filter({hasText:'Purchasing'}).waitFor();
  await page.goForward();
  await header.filter({hasText:'Reports'}).waitFor();
  await page.evaluate(()=>document.querySelector('.shell').classList.add('sidebar-user-collapsed'));
  await localNav.waitFor({state:'visible'});
  await page.evaluate(()=>{
    document.querySelector('.shell').classList.remove('sidebar-user-collapsed');
    document.querySelector('.aps-sidebar').setAttribute('data-apps-folded','');
  });
  await localNav.waitFor({state:'visible'});
  await page.evaluate(()=>{
    document.querySelector('.aps-sidebar').removeAttribute('data-apps-folded');
    document.querySelector('.aps-sidebar').classList.add('aps-sidebar-searching');
  });
  await localNav.waitFor({state:'visible'});
  await page.evaluate(()=>{
    document.querySelector('.aps-sidebar').classList.remove('aps-sidebar-searching');
    document.querySelector('[data-sidebar-app-toggle="inventory"]').setAttribute('aria-expanded','false');
  });
  await localNav.waitFor({state:'visible'});
  await rail.getByRole('link',{name:'Inventory',exact:true}).click();
  await header.filter({hasText:'Inventory'}).waitFor();
  await page.getByRole('combobox',{name:'Company',exact:true}).selectOption('PSTI');
  await page.getByRole('button',{name:'New item',exact:true}).click();
  await fill('Item name','Unsaved sidebar fixture');
  page.once('dialog',event=>event.dismiss());
  assert.equal(await scopedSelect('locations'),false);
  assert.equal(await page.getByLabel('Item name',{exact:true}).inputValue(),'Unsaved sidebar fixture');
  await dialog('New item').getByRole('button',{name:'Close',exact:true}).click();
  assert.equal(await scopedSelect('locations'),true);
  await header.filter({hasText:'Locations'}).waitFor();
  assert.equal(await page.getByRole('combobox',{name:'Company',exact:true}).inputValue(),'PSTI');
  const checks=await page.evaluate(async()=>{
    const {syncInventory,scope,calls}=window.inventoryHarness;
    const writes=calls.filter(x=>/command|save|archive|set_/.test(x.name)).length;
    const foreign=syncInventory.select({view:'reports',userId:'wrong actor',workspaceId:scope.workspaceId});
    document.querySelector('.aps-sidebar').replaceChildren();
    history.replaceState(null,'','#/inventory/reports');
    await syncInventory();
    await syncInventory(scope);
    return {writes,foreign};
  });
  assert.deepEqual(checks,{writes:0,foreign:null});
  await header.filter({hasText:'Reports'}).waitFor();
  await page.evaluate(async()=>{
    const {syncInventory,scope}=window.inventoryHarness;
    history.replaceState(null,'','#/inventory');
    await syncInventory();
    await syncInventory(scope);
  });
  await header.filter({hasText:'Dashboard'}).waitFor();
  await page.setViewportSize({width:1200,height:900});
  await page.getByText('Native Inventory · persistent master data.',{exact:true}).waitFor();
  await page.getByText('Not yet available',{exact:true}).first().waitFor();
  await page.evaluate(()=>document.documentElement.setAttribute('data-aps-monday-theme','dark'));
  await page.locator('[data-theme="dark"]').waitFor();
  await go('Reference directories');
  for(const [kind,label,value] of [['category','Category name','Components'],['unit','Unit name','Piece'],['supplier','Supplier name','Fixture supplier']]){
    await go('New '+kind);await fill(label,value);await go('Save '+kind);await dialog('New '+kind).waitFor({state:'hidden'});await page.getByText(value,{exact:true}).first().waitFor();
  }
  await go('New category');await page.getByLabel('Parent category').selectOption({label:'Components'});await fill('Category name','Sensors');await go('Save category');await page.getByText('Components / Sensors',{exact:true}).waitFor();
  await go('Locations');await go('New location');await fill('Location name','Warehouse');await go('Save location');await page.getByText('WASS · Warehouse',{exact:true}).waitFor();
  await go('New location');await page.getByLabel('Parent location').selectOption({label:'Warehouse'});await fill('Location name','Room');await go('Save location');await page.getByText('WASS · Warehouse / Room',{exact:true}).waitFor();
  await go('Inventory');await go('New item');
  await fill('SKU','QA-NATIVE-001');await fill('Item name','Fixture relay');
  await page.getByLabel('Category',{exact:true}).selectOption({label:'Components / Sensors'});
  await page.getByLabel('Unit',{exact:true}).selectOption({label:'Piece'});
  await page.getByLabel('Supplier',{exact:true}).selectOption({label:'Fixture supplier'});
  await page.getByLabel('Warehouse / location',{exact:true}).selectOption({label:'Warehouse / Room'});
  await go('Use SKU as barcode');await go('Generate QR payload');
  assert.equal(await page.getByLabel('Barcode',{exact:true}).inputValue(),'QA-NATIVE-001');
  assert.equal(await page.getByLabel('QR identifier',{exact:true}).inputValue(),'APSYNTRA-INV:WASS:QA-NATIVE-001');
  await page.locator('svg[aria-label="Barcode preview"] > *').first().waitFor();await page.getByLabel('QR code preview',{exact:true}).waitFor();
  await fill('Minimum stock','2');await fill('Unit cost (PHP)','100');
  await go('Save item');await dialog('New item').waitFor({state:'hidden'});
  await page.getByText('Fixture relay',{exact:true}).first().waitFor();
  await go('Scan barcode / QR');await fill('Barcode or QR value','QA-NATIVE-001');await go('Find item');
  await page.getByRole('dialog',{name:'Fixture relay'}).waitFor();
  await go('Edit item');await fill('Item name','Fixture relay updated');await go('Save item');await page.getByText('Fixture relay updated',{exact:true}).first().waitFor();
  await page.getByRole('textbox',{name:'Search loaded items'}).fill('QA-NATIVE');
  await page.evaluate(async()=>{const {syncInventory,scope}=window.inventoryHarness;await syncInventory(scope);});
  assert.equal(await page.getByRole('textbox',{name:'Search loaded items'}).inputValue(),'QA-NATIVE');
  await page.evaluate(()=>document.documentElement.setAttribute('data-aps-monday-theme','light'));
  await page.locator('[data-theme="light"]').waitFor();
  assert.equal(await page.getByRole('textbox',{name:'Search loaded items'}).inputValue(),'QA-NATIVE');
  await page.getByRole('combobox',{name:'Company',exact:true}).selectOption('PSTI');
  await page.getByText('No matching item records.').first().waitFor();
  await page.getByRole('combobox',{name:'Company',exact:true}).selectOption('ALL');
  await page.getByText('Fixture relay updated',{exact:true}).first().waitFor();
  // Simulate another committed session update and verify stale-write recovery.
  await page.getByRole('row').filter({hasText:'QA-NATIVE-001'}).getByRole('button',{name:'View'}).click();
  await go('Edit item');
  await page.evaluate(()=>{const {state}=window.inventoryHarness;const prior=state.items[0];state.items[0]={...prior,version:prior.version+1};});
  await fill('Item name','Stale edit');await go('Save item');
  await page.getByRole('alert').getByText(/another session/).waitFor();
  const stale=await page.evaluate(()=>{const {state,calls}=window.inventoryHarness;return {storedVersion:state.items[0].version,storedName:state.items[0].name,attempt:calls.filter(c=>c.name==='inventory_save_item_v1').at(-1).args.p_expected_version};});
  assert.equal(stale.attempt,stale.storedVersion-1,'The signed editor must submit its original version');
  assert.equal(stale.storedName,'Fixture relay updated','The stale edit must not commit');
  await go('Close');await go('Refresh');
  await page.getByText('Fixture relay updated',{exact:true}).first().waitFor();
  // Remount the same signed host: the fixture transport retains committed records.
  await page.evaluate(async()=>{const {syncInventory,auth,scope}=window.inventoryHarness;auth.isSignedIn=false;await syncInventory(scope);});
  assert.equal(await page.locator('#inventory-native-host').evaluate(x=>x.shadowRoot.childNodes.length),0);
  await page.evaluate(async()=>{const {syncInventory,auth,scope}=window.inventoryHarness;auth.isSignedIn=true;await syncInventory(scope);});
  await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
  await go('Inventory');await page.getByText('Fixture relay updated',{exact:true}).first().waitFor();
  for(const [width,hostWidth,direction] of [[1440,1068,'row'],[820,513,'column'],[390,366,'column']]){
    await page.setViewportSize({width,height:900});await page.locator('#inventory-native-host').evaluate((node,w)=>{node.style.width=w+'px';},hostWidth);
    // CSS can reflow before ResizeObserver's React update commits. Wait for the
    // actual active layout, then assert both the visible count and exclusive mounting.
    const activeLayout=page.locator(direction==='column'?'.inventory-mobile-layout':'.inventory-table-layout');
    const inactiveLayout=page.locator(direction==='column'?'.inventory-table-layout':'.inventory-mobile-layout');
    await activeLayout.waitFor({state:'visible'});
    await inactiveLayout.waitFor({state:'detached'});
    const layout=await page.locator('.inventory-root').evaluate(node=>({width:node.clientWidth,scroll:node.scrollWidth,direction:getComputedStyle(node.firstElementChild).flexDirection}));
    assert.equal(layout.width,hostWidth);assert.equal(layout.direction,direction);assert.ok(layout.scroll<=layout.width,'Inventory overflow');
    assert.equal(await page.locator('[data-mobile-stock]:visible').count(),direction==='column'?1:0);
  }
  await page.setViewportSize({width:1440,height:900});await page.locator('#inventory-native-host').evaluate(node=>{node.style.width='1068px';});
  await page.getByRole('row').filter({hasText:'QA-NATIVE-001'}).getByRole('button',{name:'View'}).click();await go('Archive item');await go('Confirm archive');
  await page.getByText('No matching item records.').first().waitFor();
  await page.getByLabel('Include archived items').check();await page.getByText('Fixture relay updated',{exact:true}).first().waitFor();
  await page.getByText('Archived',{exact:true}).first().waitFor();
  await go('Stock Movements');await page.getByRole('heading',{name:'Stock Movements — not yet available'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Record movement'}).count(),0);
  // Enable transaction contracts only after verifying the old backend fallback.
  // Fixture transport checks UI wiring, not database transaction integrity.
  await page.evaluate(()=>{
    const {state}=window.inventoryHarness;
    const active={...state.items[0],archived_at:null,version:1};
    state.items[0]=active;
    const dest={...active,id:crypto.randomUUID(),company_code:'PSTI',name:'Fixture destination',sku:'QA-PSTI-001'};
    const location={id:crypto.randomUUID(),workspace_id:active.workspace_id,company_code:'PSTI',name:'Destination warehouse',depth:1,parent_id:null,version:1};
    state.locations.push(location);state.items.push({...dest,default_location_id:location.id});
    state.items.push({...active,id:crypto.randomUUID(),sku:'QA-NATIVE-002',name:'Fixture second item'},
      {...dest,id:crypto.randomUUID(),sku:'QA-PSTI-002',name:'Fixture second destination',default_location_id:location.id});
    state.transactions=true;state.loseReceipt=true;
  });
  await go('Refresh');
  await page.getByRole('heading',{name:'Record movement',exact:true}).waitFor();
  await page.getByLabel('Stock item',{exact:true}).selectOption({label:'WASS · QA-NATIVE-001 — Fixture relay updated'});
  await page.getByLabel('Stock location',{exact:true}).selectOption({label:'Warehouse / Room'});
  await fill('Quantity','10.125');await fill('Reason','Opening fixture');await go('Record movement');
  await page.getByRole('button',{name:'Retry original command'}).waitFor();
  await go('Retry original command');
  await page.getByText('On hand: 10.125',{exact:true}).waitFor();
  const retryIds=await page.evaluate(()=>window.inventoryHarness.calls.filter(c=>c.name==='inventory_post_movement_v1').map(c=>c.args.p_command_id));
  assert.equal(retryIds.length,2);assert.equal(retryIds[0],retryIds[1]);
  await go('Transfers');
  await page.getByLabel('Source item',{exact:true}).selectOption({label:'WASS · QA-NATIVE-001 — Fixture relay updated'});
  await page.getByLabel('Source location',{exact:true}).selectOption({label:'Warehouse / Room'});
  await page.getByLabel('Destination item',{exact:true}).selectOption({label:'PSTI · QA-PSTI-001 — Fixture destination'});
  await page.getByLabel('Destination location',{exact:true}).selectOption({label:'Destination warehouse'});
  await fill('Quantity','2.000');await go('Create transfer');
  await page.getByText('draft',{exact:true}).waitFor();await go('Submit');
  await page.getByText('requested',{exact:true}).waitFor();await go('Approve');
  await page.getByText('approved',{exact:true}).waitFor();await go('Dispatch');
  await page.getByText('in transit',{exact:true}).waitFor();await fill('Receive quantity','1');await go('Receive');
  await page.getByText('partially received',{exact:true}).waitFor();await fill('Receive quantity','1');await go('Receive');
  await page.getByText('received',{exact:true}).waitFor();
  await go('Requisitions');
  await page.getByLabel('Stock item',{exact:true}).selectOption({label:'WASS · QA-NATIVE-001 — Fixture relay updated'});
  await page.getByLabel('Stock location',{exact:true}).selectOption({label:'Warehouse / Room'});
  await fill('Quantity','2');await fill('Department','IT');await fill('Purpose','Fixture');await go('Create requisition');
  await page.getByText('requested',{exact:true}).waitFor();await go('Approve');
  await page.getByText('approved',{exact:true}).waitFor();await fill('Issue quantity','1');await go('Issue');
  await page.getByText('partially issued',{exact:true}).waitFor();await fill('Issue quantity','1');await go('Issue');
  await page.getByText('issued',{exact:true}).waitFor();await fill('Return quantity','2');await go('Return');
  await page.getByText('returned',{exact:true}).waitFor();
  await go('Transfers');await page.getByLabel('Multi-item document').check();
  for(const [n,src,dst] of [[1,'WASS · QA-NATIVE-001 — Fixture relay updated','PSTI · QA-PSTI-001 — Fixture destination'],[2,'WASS · QA-NATIVE-002 — Fixture second item','PSTI · QA-PSTI-002 — Fixture second destination']]){
    await page.getByLabel('Line '+n+' source item',{exact:true}).selectOption({label:src});
    await page.getByLabel('Line '+n+' source location',{exact:true}).selectOption({label:'Warehouse / Room'});
    await page.getByLabel('Line '+n+' destination item',{exact:true}).selectOption({label:dst});
    await page.getByLabel('Line '+n+' destination location',{exact:true}).selectOption({label:'Destination warehouse'});
    await fill('Line '+n+' quantity','1');
  }
  await go('Create transfer');
  const transferBatch=page.locator('article').filter({has:page.getByText('2-item transfer',{exact:true})});
  await transferBatch.waitFor();await transferBatch.getByRole('button',{name:'Submit document'}).click();
  await transferBatch.getByRole('button',{name:'Approve document'}).click();
  await transferBatch.getByRole('button',{name:'Dispatch document'}).click();
  await transferBatch.getByLabel('Line 1 Receive quantity',{exact:true}).fill('1');await transferBatch.getByRole('button',{name:'Receive line 1'}).click();
  await transferBatch.getByText('partially received',{exact:true}).waitFor();
  await transferBatch.getByLabel('Line 2 Receive quantity',{exact:true}).fill('1');await transferBatch.getByRole('button',{name:'Receive line 2'}).click();
  await transferBatch.locator('.status').filter({hasText:/^received$/}).waitFor();
  await go('Requisitions');await page.getByLabel('Multi-item document').check();
  await fill('Department','IT');await fill('Purpose','Multi-item fixture');
  for(const [n,src] of [[1,'WASS · QA-NATIVE-001 — Fixture relay updated'],[2,'WASS · QA-NATIVE-002 — Fixture second item']]){
    await page.getByLabel('Line '+n+' source item',{exact:true}).selectOption({label:src});
    await page.getByLabel('Line '+n+' source location',{exact:true}).selectOption({label:'Warehouse / Room'});
    await fill('Line '+n+' quantity','1');
  }
  await go('Create requisition');
  const requisitionBatch=page.locator('article').filter({has:page.getByText('2-item requisition',{exact:true})});
  await requisitionBatch.waitFor();await requisitionBatch.getByRole('button',{name:'Approve document'}).click();
  await requisitionBatch.getByLabel('Line 1 Issue quantity',{exact:true}).fill('1');await requisitionBatch.getByRole('button',{name:'Issue line 1'}).click();
  await requisitionBatch.getByLabel('Line 2 Issue quantity',{exact:true}).fill('1');await requisitionBatch.getByRole('button',{name:'Issue line 2'}).click();
  await requisitionBatch.getByLabel('Line 1 Return quantity',{exact:true}).fill('1');await requisitionBatch.getByRole('button',{name:'Return line 1'}).click();
  await requisitionBatch.getByLabel('Line 2 Return quantity',{exact:true}).fill('1');await requisitionBatch.getByRole('button',{name:'Return line 2'}).click();
  await requisitionBatch.locator('.status').filter({hasText:/^returned$/}).waitFor();
  await go('Inventory');await page.getByRole('row').filter({hasText:'QA-NATIVE-001'}).getByText(/10\.125 on hand/).waitFor();
  await go('Dashboard');await page.getByText('Native stock transactions are available.',{exact:false}).waitFor();
  await page.getByRole('heading',{name:'Recent stock movements'}).waitFor();
  await page.getByText('Opening fixture',{exact:false}).waitFor();
  await go('Purchasing');await page.getByRole('heading',{name:'Purchasing — service unavailable'}).waitFor();
  await page.evaluate(()=>{window.inventoryHarness.state.purchasing=true;});
  await go('Refresh');await page.getByRole('heading',{name:'New purchase',exact:true}).waitFor();
  await page.getByLabel('Supplier',{exact:true}).selectOption({label:'Fixture supplier'});
  await page.getByLabel('Existing Supplier PO',{exact:true}).selectOption({label:'Fixture supplier PO · Approved'});
  await go('Find Selected RFQ quotation');
  await page.getByLabel('Selected RFQ quotation',{exact:true}).selectOption({label:'QA-RFQ-CONTEXT · selected quote QA-QUOTE-CONTEXT · revision 2'});
  await fill('Search Customer PO (context only)','QA-CUSTOMER');await go('Find Customer PO (context only)');
  await page.getByLabel('Customer PO (context only)',{exact:true}).selectOption({label:'QA-CUSTOMER-CONTEXT · Synthetic customer'});
  await fill('Search Fund request (context only)','QA-FUND');await go('Find Fund request (context only)');
  await page.getByLabel('Fund request (context only)',{exact:true}).selectOption({label:'QA-FUND-CONTEXT · Synthetic funding reference'});
  await fill('Purchase / fulfillment reference','QA-PURCHASE-01');
  await fill('Order date','2026-12-06');await fill('Expected delivery','2026-12-10');
  await go('Add purchase line');
  for(const [n,item] of [[1,'WASS · QA-NATIVE-001 — Fixture relay updated'],[2,'WASS · QA-NATIVE-002 — Fixture second item']]){
    await page.getByLabel('Line '+n+' item',{exact:true}).selectOption({label:item});
    await page.getByLabel('Line '+n+' location',{exact:true}).selectOption({label:'Warehouse / Room'});
    await fill('Line '+n+' quantity','2');await fill('Line '+n+' unit price','17.2500');
  }
  await go('Create purchase');
  const purchase=page.locator('article').filter({hasText:'QA-PURCHASE-01'});
  await purchase.locator('.status').filter({hasText:/^draft$/}).waitFor();
  await purchase.getByRole('button',{name:'View source references'}).click();await purchase.getByText(/RFQ: QA-RFQ-CONTEXT/).waitFor();await purchase.getByText(/CLIENT: QA-CUSTOMER-CONTEXT/).waitFor();await purchase.getByText(/FUND: QA-FUND-CONTEXT/).waitFor();
  await purchase.getByRole('button',{name:'Edit draft'}).click();await fill('Expected delivery','2026-12-11');await go('Save purchase draft');
  await purchase.getByText(/Expected 2026-12-11/).waitFor();
  await purchase.getByRole('button',{name:'Submit purchase'}).click();await purchase.locator('.status').filter({hasText:/^submitted$/}).waitFor();
  await go('Dashboard');await page.getByText('Awaiting confirmation',{exact:true}).waitFor();
  await go('Purchasing');await purchase.getByRole('button',{name:'Confirm purchase'}).click();
  await purchase.locator('.status').filter({hasText:/^confirmed$/}).waitFor();
  await page.evaluate(()=>{window.inventoryHarness.state.losePurchaseReceipt=true;});
  await purchase.getByLabel('Delivery reference',{exact:true}).fill('QA-DELIVERY-01');
  await purchase.getByLabel('Receive line 1 · WASS · QA-NATIVE-001 — Fixture relay updated',{exact:true}).fill('1.125');
  await purchase.getByRole('button',{name:'Post receipt'}).click();await go('Retry original command');
  await purchase.locator('.status').filter({hasText:/^partially received$/}).waitFor();
  await purchase.getByRole('button',{name:'View receipt history'}).click();await purchase.getByText('QA-DELIVERY-01',{exact:true}).waitFor();
  await purchase.getByLabel('Delivery reference',{exact:true}).fill('QA-DELIVERY-02');
  await purchase.getByLabel('Receive line 1 · WASS · QA-NATIVE-001 — Fixture relay updated',{exact:true}).fill('0.875');
  await purchase.getByLabel('Receive line 2 · WASS · QA-NATIVE-002 — Fixture second item',{exact:true}).fill('2');
  await purchase.getByRole('button',{name:'Post receipt'}).click();await purchase.locator('.status').filter({hasText:/^received$/}).waitFor();
  await purchase.getByText('QA-DELIVERY-02',{exact:true}).waitFor();
  await page.getByLabel('Supplier',{exact:true}).selectOption({label:'Fixture supplier'});
  await fill('Purchase / fulfillment reference','QA-PURCHASE-CLOSE');
  await fill('Order date','2026-12-06');await fill('Expected delivery','2026-12-10');
  await page.getByLabel('Line 1 item',{exact:true}).selectOption({label:'WASS · QA-NATIVE-002 — Fixture second item'});
  await page.getByLabel('Line 1 location',{exact:true}).selectOption({label:'Warehouse / Room'});
  await fill('Line 1 quantity','2');await fill('Line 1 unit price','17.2500');await go('Create purchase');
  const closePurchase=page.locator('article').filter({hasText:'QA-PURCHASE-CLOSE'});
  await closePurchase.getByRole('button',{name:'Submit purchase'}).click();
  await closePurchase.getByRole('button',{name:'Confirm purchase'}).click();
  await closePurchase.getByLabel('Delivery reference',{exact:true}).fill('QA-CLOSE-DELIVERY');
  await closePurchase.getByLabel('Receive line 1 · WASS · QA-NATIVE-002 — Fixture second item',{exact:true}).fill('1');
  await closePurchase.getByRole('button',{name:'Post receipt'}).click();
  await closePurchase.getByRole('button',{name:'Close undelivered remainder'}).click();
  await closePurchase.getByLabel('Closeout reason',{exact:true}).fill('Supplier cannot deliver remaining quantity');
  await closePurchase.getByRole('button',{name:'Confirm close remainder'}).click();
  await closePurchase.locator('.status').filter({hasText:/^closed partial$/}).waitFor();
  await closePurchase.getByText(/Closed remainder 1\.000/).waitFor();
  await closePurchase.getByRole('button',{name:'View receipt history'}).click();
  await closePurchase.getByText('QA-CLOSE-DELIVERY',{exact:true}).waitFor();
  await go('Inventory');await page.getByRole('row').filter({hasText:'QA-NATIVE-001'}).getByText(/12\.125 on hand/).waitFor();
  await go('Stock Movements');
  await page.getByLabel('Stock item',{exact:true}).selectOption({label:'WASS · QA-NATIVE-001 — Fixture relay updated'});
  await page.getByText('On hand: 12.125',{exact:true}).waitFor();
  await page.getByLabel('Physical stock count',{exact:true}).check();
  await page.getByLabel('Stock location',{exact:true}).selectOption({label:'Warehouse / Room'});
  await fill('Counted quantity','12.625');await fill('Reason','QA count variance');
  await go('Reconcile physical count');await page.getByText('On hand: 12.625',{exact:true}).waitFor();
  await fill('Counted quantity','12.625');await fill('Reason','QA count no variance');
  await go('Reconcile physical count');
  await page.waitForFunction(()=>window.inventoryHarness.state.stocktakes?.length===2);
  assert.equal(await page.evaluate(()=>window.inventoryHarness.state.stocktakes.filter(x=>x.movementId!==null).length),1);
  await go('Dashboard');await page.getByText('Purchase receipt',{exact:false}).first().waitFor();
  await page.evaluate(()=>{const {state}=window.inventoryHarness;const i=state.items.findIndex(i=>i.sku==='QA-NATIVE-001');state.items[i]={...state.items[i],archived_at:'2026-12-06T00:00:00Z'};});
  await go('Refresh');await page.getByText('WASS · QA-NATIVE-001 — Fixture relay updated',{exact:true}).first().waitFor();
  await go('Transfers');await page.getByText(/QA-NATIVE-001 — Fixture relay updated/).first().waitFor();
  assert.equal(await page.getByLabel('Source item',{exact:true}).locator('option').filter({hasText:'QA-NATIVE-001'}).count(),0);
  const purchaseCalls=await page.evaluate(()=>window.inventoryHarness.calls.filter(c=>c.name==='inventory_purchase_command_v1'&&c.args.p_record.delivery_reference==='QA-DELIVERY-01'));
  assert.equal(purchaseCalls.length,2);assert.equal(purchaseCalls[0].args.p_command_id,purchaseCalls[1].args.p_command_id);
  await go('Dashboard');
  await go('Reports');await go('Run report');await page.getByRole('alert').getByText(/not activated/).waitFor();
  await page.evaluate(()=>{window.inventoryHarness.state.reports=true;});
  await go('Run report');await page.locator('#inventory-report-print').getByRole('heading',{name:'Stock on hand',exact:true}).waitFor();
  await page.getByRole('cell',{name:'2.125',exact:true}).first().waitFor();
  await page.getByLabel('Report type',{exact:true}).selectOption('movements');
  await go('Run report');await page.locator('#inventory-report-print').getByRole('heading',{name:'Stock movement ledger',exact:true}).waitFor();
  await go('Load more report rows');
  await page.locator('#inventory-report-print').getByText('2 loaded rows',{exact:false}).waitFor();
  const downloadPromise=page.waitForEvent('download');
  await go('Export report CSV');const download=await downloadPromise;
  assert.equal(download.suggestedFilename(),'inventory-movements-all.csv');
  const csv=await readFile(await download.path(),'utf8');
  assert(csv.includes('Purchase receipt')&&csv.includes('Movement'));
  const xlsxPromise=page.waitForEvent('download');
  await go('Export report XLSX');const xlsxDownload=await xlsxPromise;
  assert.equal(xlsxDownload.suggestedFilename(),'inventory-movements-all.xlsx');
  const xlsx=await readFile(await xlsxDownload.path());
  assert(xlsx.subarray(0,4).equals(Buffer.from([0x50,0x4b,0x03,0x04]))&&xlsx.length>1000);
  await page.evaluate(()=>{Object.defineProperty(window,'print',{configurable:true,value:()=>{window.inventoryPrintCalled=true;}});});
  await go('Print report');await page.waitForFunction(()=>window.inventoryPrintCalled===true);
  await go('Inventory');const policyRow=page.getByRole('row').filter({hasText:'QA-NATIVE-002'});
  await policyRow.getByRole('button',{name:'View',exact:true}).click();
  await page.getByRole('heading',{name:'Replenishment policy',exact:true}).waitFor();
  await fill('Reorder point','20');await fill('Maximum stock','40');await go('Save replenishment policy');
  await page.getByText('Replenishment policy saved.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await policyRow.getByRole('button',{name:'View',exact:true}).click();
  await page.getByLabel('Reorder point',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Reorder point',{exact:true}).inputValue(),'20.000');
  assert.equal(await page.getByLabel('Maximum stock',{exact:true}).inputValue(),'40.000');
  await fill('Reorder point','');await fill('Maximum stock','');await go('Save replenishment policy');
  await page.getByText('Replenishment policy saved.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await go('Dashboard');await page.getByRole('heading',{name:'Six-month stock movement activity'}).waitFor();await page.getByRole('heading',{name:'90-day issue frequency'}).waitFor();
  await page.evaluate(()=>{window.inventoryHarness.state.unavailable=true;});
  await go('Refresh');await page.getByRole('alert').getByText(/not activated/).waitFor();
  const calls=await page.evaluate(()=>window.inventoryHarness.calls);
  assert.ok(calls.some(x=>x.name==='inventory_snapshot_v1'&&x.kind==='read'));
  const readNames=['inventory_identifier_lookup_v1','inventory_snapshot_v1','inventory_metrics_v1','inventory_stock_detail_v1','inventory_documents_v1','inventory_batches_v1','inventory_stock_overview_v1','inventory_item_labels_v1','inventory_purchases_v1','inventory_purchase_sources_v1','inventory_purchase_history_v1','inventory_purchase_metrics_v1','inventory_purchase_context_v1','inventory_report_v1','inventory_operational_summary_v1','inventory_replenishment_policy_v1'];
  assert.ok(calls.filter(x=>readNames.includes(x.name)).every(x=>x.kind==='read'));
  assert.ok(calls.filter(x=>!readNames.includes(x.name)).every(x=>x.kind==='mutation'&&x.retry===false));
  assert.deepEqual(errors,[]);
  console.log('PASS: packaged native host, signed DomainApi transport fixture, reference and item CRUD/archive, company scope, stale-write recovery, remount readback, responsive and theme parity, unavailable backend without fallback');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
