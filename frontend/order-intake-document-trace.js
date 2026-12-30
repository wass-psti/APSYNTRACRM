import {oiIcon} from './order-intake-icons.js';

const categories={
 generated_confirmation:'Generated confirmation',
 client_po:'Client PO',
 uploaded_confirmation:'Uploaded confirmation',
 supporting:'Supporting file'
};
const documentLimit=20;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

export async function readOrderIntakeDocumentTrace(client,order,{offset=0}={}){
 if(!order?.id||order.workspace_id!==client.workspaceId||!['native','legacy'].includes(order.record_kind)||!Number.isSafeInteger(offset)||offset<0){
  throw Error('Invalid Order Intake document trace scope');
 }
 const params=new URLSearchParams({
  select:'id,workspace_id,order_id,record_kind,order_revision,category,filename,stored,byte_count',
  workspace_id:'eq.'+client.workspaceId,order_id:'eq.'+order.id,record_kind:'eq.'+order.record_kind,
  order:'created_at.desc,id.desc',offset:String(offset),limit:String(documentLimit+1)
 });
 const rows=await client.request(()=>client.auth.authorized('/rest/v1/order_intake_document_registry?'+params,{retryableRead:true}));
 if(!Array.isArray(rows)||rows.length>documentLimit+1||rows.some(row=>
   !row?.id||row.workspace_id!==order.workspace_id||row.order_id!==order.id||row.record_kind!==order.record_kind||
   !Object.hasOwn(categories,row.category)||typeof row.filename!=='string'||!row.filename||
   !Number.isSafeInteger(row.order_revision)||row.order_revision<1||
   !(row.stored===true?Number.isSafeInteger(row.byte_count)&&row.byte_count>0:
    row.stored===false&&row.category==='generated_confirmation'&&row.byte_count===null))){
  throw Error('Invalid Order Intake document trace response');
 }
 return {rows:rows.slice(0,documentLimit),hasMore:rows.length>documentLimit};
}

function renderDocumentEntry(row){
 const status=row.stored?'Stored file · '+row.byte_count.toLocaleString('en-US')+' bytes':'Audit only · file not stored';
 return '<dt>'+esc(categories[row.category])+' · Order revision '+row.order_revision+'</dt>'+
  '<dd>'+(row.stored?esc(row.filename)+' · ':'')+status+(row.stored&&['generated_confirmation','client_po'].includes(row.category)?'<br><button type="button" class="secondary" data-oi-action="document-download" data-oi-id="'+esc(row.id)+'">'+oiIcon('download')+'Download PDF</button>':'')+'</dd>';
}

export function renderOrderIntakeDocumentTrace(order,trace){
 if(!trace)return '';
 const refs=[
  [order.po_file_reference,'Historical client PO reference'],
  [order.confirmation_reference,'Historical confirmation reference']
 ].filter(([value])=>order.record_kind==='legacy'&&String(value??'').trim());
 const history=refs.length?'<dl class="oi-detail-grid">'+refs.map(([,label])=>
  '<div><dt>'+label+'</dt><dd>Reference only · file not verified</dd></div>').join('')+'</dl>':'';
 const clientFiles=trace.rows?.filter(row=>row.category==='client_po')||[];
 const otherFiles=trace.rows?.filter(row=>row.category!=='client_po')||[];
 const entries=trace.error?'<p>Document history could not be loaded. Refresh the order to retry.</p>':
  otherFiles.length?'<dl class="oi-detail-grid">'+otherFiles.map(row=>'<div>'+renderDocumentEntry(row)+'</div>').join('')+'</dl>':
   (clientFiles.length?'<p>No confirmation or other document entries in this page.</p>':'<p>No file or audit entries for this order.</p>');
 return '<section class="oi-drawer-section"><h3>'+oiIcon('file-text')+'Document traceability</h3>'+
  history+entries+'</section><section class="oi-drawer-section"><h3>'+oiIcon('file-text')+'Client PO attachments</h3>'+
  '<p>Upload original client-supplied purchase order PDFs, separate from generated confirmations.</p>'+
  '<button type="button" class="secondary" data-oi-action="client-po-upload">'+oiIcon('plus')+'Attach client PO PDF</button>'+
  (clientFiles.length?'<dl class="oi-detail-grid">'+clientFiles.map(row=>'<div>'+renderDocumentEntry(row)+'</div>').join('')+'</dl>':trace.error?'':'<p>No original client PO PDFs stored in this page.</p>')+
  (trace.hasMore?'<p>Showing the latest '+documentLimit+' document entries.</p><button type="button" class="secondary" data-oi-action="document-more">'+oiIcon('chevrons-down')+'Load older documents</button>':'')+'</section>';
}
