// Instrument only the disposable browser hosts. No record values or credentials.
import assert from 'node:assert/strict';

export function addMaterialSaveProbe(path, source) {
 if(path!=='/frontend/app.js')return source;
 const start=source.indexOf("if(event.target.id==='mrh-add-material-form'){");
 const end=source.indexOf("if(event.target.matches('[data-ft3-receipt]'))",start);
 assert.ok(start>=0&&end>start,'Expected exact Material form handler');
 let handler=source.slice(start,end);
 function replace(before,after){
  assert.equal(handler.split(before).length,2,'Unexpected Material save probe boundary');
  handler=handler.replace(before,after);
 }
 replace("  const status=form.querySelector('[data-mrh-add-status]');",
 `  const status=form.querySelector('[data-mrh-add-status]');
  const traceSave=(stage,extra={})=>{
   if(!Array.isArray(globalThis.__mrhSaveTrace))return;
   globalThis.__mrhSaveTrace.push({stage,ms:Math.round(performance.now()),hash:location.hash,
    authorized:authorized(),busy:state.mrhAddBusy,addView:state.mrhAddView,
    connected:form.isConnected,disabled:button.disabled,pending:!!pendingBoardContent,
    rows:state.board?.items?.length??null,...extra});
  };`);
 replace("  state.mrhAddBusy=true;button.disabled=true;button.textContent='Saving material…';",
 "  state.mrhAddBusy=true;button.disabled=true;button.textContent='Saving material…';\n traceSave('submit');");
 replace("   if(!authorized())return;\n   committed=true;\n   db.invalidateBoardCache(null,{invalidateContext:false});",
 "   traceSave('signed-create-returned');\n   if(!authorized())return;\n   committed=true;\n   db.invalidateBoardCache(null,{invalidateContext:false});");
 replace("   await loadMaterialSourcingRoute();",
 "   traceSave('before-register-reload');\n   await loadMaterialSourcingRoute();\n   traceSave('after-register-reload');");
 replace("   await openBoardItemDetails(created.itemId);",
 "   traceSave('before-detail');\n   await openBoardItemDetails(created.itemId);\n   traceSave('after-detail');");
 replace("  }).catch(error=>{",
 "  }).catch(error=>{\n   traceSave('error',{name:error?.name,status:error?.status??null});");
 replace("   state.mrhAddBusy=false;\n   if(committed)publishMaterialRegisterAfterCommittedSave(snapshot);\n   if(authorized()&&!uncertain&&form.isConnected){",
 "   state.mrhAddBusy=false;\n   traceSave('finally-before-control');\n   if(committed)publishMaterialRegisterAfterCommittedSave(snapshot);\n   traceSave('after-committed-publication');\n   if(authorized()&&!uncertain&&form.isConnected){");
 replace("    button.disabled=false;button.textContent='＋ Add Material';\n   }",
 "    button.disabled=false;button.textContent='＋ Add Material';\n   }\n   traceSave('finally-after-control');");
 return source.slice(0,start)+handler+source.slice(end);
}
