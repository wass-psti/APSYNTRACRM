/** Start acquisition on the initiating click. Nothing is persisted on cancellation. */
export function changeShiftDialog(capture, save) {
 const dialog=document.createElement('dialog');
 dialog.setAttribute('aria-labelledby','tt-change-heading');
 dialog.style.cssText='width:min(25rem,92vw);border:1px solid #8796ac66;border-radius:16px;padding:1.4rem;color:CanvasText;background:Canvas;color-scheme:light dark';
 dialog.innerHTML=`<form style="display:grid;gap:1rem">
  <h2 id="tt-change-heading" style="margin:0">Change Shift</h2>
  <p style="margin:0">Choose when your nine-hour shift starts today in Philippine time. You still need to clock in separately.</p>
  <label>Expected clock-in time (PHT)
   <input type="time" required step="60" autofocus style="display:block;width:100%;box-sizing:border-box;padding:.6rem;margin-top:.4rem;font:inherit">
  </label>
  <small>Saving records the location captured when you opened this form.</small>
  <div role="status" aria-live="polite">Finding your location…</div>
  <div style="display:flex;justify-content:flex-end;gap:.6rem">
   <button type="button" style="padding:.65rem 1rem">Cancel</button>
   <button type="submit" disabled style="padding:.65rem 1rem">Save shift</button>
  </div>
 </form>`;
 document.body.append(dialog);
 const form=dialog.querySelector('form'),input=form.querySelector('input');
 const [cancel,submit]=form.querySelectorAll('button');
 const status=form.querySelector('[role=status]');
 let geo,saving=false;
 dialog.showModal();
 return new Promise(resolve=>{
  dialog.oncancel=event=>{if(saving)event.preventDefault();};
  dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='saved');};
  cancel.onclick=()=>dialog.close();
  capture().then(position=>{
   if(!dialog.open)return;
   geo=position;
   status.textContent='Location captured (±'+Math.ceil(geo.accuracy)+' m).';
   submit.disabled=false;
  }).catch(()=>{
   status.textContent='Location unavailable. Allow location access and reopen Change Shift.';
  });
  form.onsubmit=async event=>{
   event.preventDefault();
   if(!geo||saving||!input.value)return;
   saving=cancel.disabled=submit.disabled=input.disabled=true;
   status.textContent='Saving shift…';
   try{
    await save(input.value,geo);
    dialog.close('saved');
   }catch(error){
    saving=cancel.disabled=submit.disabled=input.disabled=false;
    status.textContent=error.message||'Unable to confirm the shift. Refresh attendance.';
   }
  };
 });
}
