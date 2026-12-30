/** Presentation-only inline liquidation state. Existing service owns every financial write. */
import {validateFRTReceipts,projectFRTDraftReconciliation,projectFRTExpenseAllocation} from './frt-liquidation.js';
import {validateLiquidationFiles,FRT_LIQUIDATION_FILE_LIMIT} from './frt-liquidation-attachments.js';

export function frtLiquidationPanel(detail,bank,now=Date.now()){
 const available=detail?.financeApproved===true&&!detail.closed&&detail.liquidationSettled===false&&detail.status!=='REJECTED';
 if(!available)return null;
 const executed=Date.parse(bank?.executedAt||''),deadline=Date.parse(bank?.deadlineAt||'');
 const recorded=bank?.recorded===true&&bank.source==='STAFF_RECORDED_BANK_EVIDENCE'&&
  Number.isFinite(executed)&&Number.isFinite(deadline)&&deadline-executed===72*60*60*1000;
 if(!recorded)return {title:'Complete Liquidation',message:'The 3-day deadline starts from signed bank execution. No transfer deadline is recorded.',overdue:false,days:null};
 const overdue=now>deadline;
 return {title:overdue?'Liquidation Overdue':'Liquidation Required',
  message:overdue?'Submit the outstanding expenses for Finance review.':'Submit expenses within 3 days of recorded bank execution.',
  overdue,days:Math.floor(Math.max(0,now-executed)/(24*60*60*1000))};
}

export function createFRTInlineLiquidationSession({snapshot,submit,download,onCancel,onSuccess,isCurrent}){
 if(!snapshot?.eligible||typeof submit!=='function')throw Error('Signed liquidation is unavailable.');
 let nextId=0;
 const listeners=new Set(),extended=snapshot.detailVersion===1;
 const initial=!snapshot.submissionCount&&snapshot.items?.length?snapshot.items:[{}];
 const newRow=row=>({key:++nextId,description:String(row.description??''),receiptDate:String(row.receiptDate??''),
  requestedAmount:String(row.requestedAmount??''),amount:String(row.amount??''),vendor:String(row.vendor??''),
  orInvoiceNo:String(row.orInvoiceNo??''),vendorAddress:String(row.vendorAddress??''),vendorTin:String(row.vendorTin??'')});
 const saved=Array.isArray(snapshot.attachments)?snapshot.attachments:[];
 let model={items:initial.map(newRow),notes:'',files:[],busy:false,attempted:false,completed:false,error:'',downloadId:null};
 let disposed=false;
 const current=()=>!disposed&&isCurrent();
 const update=patch=>{if(current()){model={...model,...patch};for(const listener of listeners)listener();}};
 const editable=()=>current()&&!model.busy&&!model.attempted&&!model.completed;
 const fields=()=>({items:model.items.map(({key,...item})=>item),notes:model.notes,files:model.files});
 function edit(key,field,value){
  if(!editable()||!['description','receiptDate','requestedAmount','amount','vendor','orInvoiceNo','vendorAddress','vendorTin'].includes(field))return;
  update({items:model.items.map(row=>row.key===key?{...row,[field]:String(value)}:row),error:''});
 }
 function add(){if(editable()&&model.items.length<100)update({items:[...model.items,newRow({})],error:''});}
 function remove(key){if(editable()&&model.items.length>1)update({items:model.items.filter(row=>row.key!==key),error:''});}
 function setNotes(value){if(editable())update({notes:String(value).slice(0,2000),error:''});}
 function addFiles(files){
  if(!editable()||!extended)return;
  try{const next=[...model.files,...Array.from(files)];validateLiquidationFiles(next,saved.length);update({files:next,error:''});}
  catch(error){update({error:error.message});}
 }
 function removeFile(index){if(editable())update({files:model.files.filter((_file,i)=>i!==index),error:''});}
 function calculation(){
  try{
   const data=fields();
   validateFRTReceipts(data.items,{extended});
   if(extended)validateLiquidationFiles(data.files,saved.length);
   return {valid:true,reconciliation:projectFRTDraftReconciliation(snapshot.requestedAmount,data.items,snapshot.spentAmount),
    allocation:extended?projectFRTExpenseAllocation(snapshot.requestedAmount,data.items):null};
  }catch{return {valid:false,reconciliation:null,allocation:null};}
 }
 async function commit(){
  if(!current()||model.busy||model.completed||!calculation().valid)return;
  const data=fields();
  update({busy:true,attempted:true,error:''});
  let receipt;
  try{receipt=await submit(data);}
  catch(error){update({busy:false,error:(error?.message||'Liquidation could not be confirmed.')+' Retry this exact draft or reopen the request to reconcile.'});return;}
  if(!current())return;
  update({busy:false,completed:true,error:''});
  try{await onSuccess(receipt);}
  catch{update({error:'Liquidation was saved and verified. Reopen details to refresh the display.'});}
 }
 async function getFile(id){
  if(!current()||model.busy||model.downloadId||!saved.some(file=>file.id===id&&file.available))return;
  update({downloadId:id,error:''});
  try{await download(id);}catch(error){update({error:error?.message||'Download failed.'});}
  finally{update({downloadId:null});}
 }
 return {snapshot,saved,extended,fileLimit:FRT_LIQUIDATION_FILE_LIMIT,read:()=>model,current,
  subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
  edit,add,remove,setNotes,addFiles,removeFile,calculation,commit,getFile,
  cancel(){if(current()&&!model.busy)onCancel();},
  dispose(){disposed=true;listeners.clear();}
 };
}
